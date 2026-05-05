// 3-copy voucher print page. Server component fetches the voucher +
// student + institution + primary guardian; the client component owns
// the Print button and the @media print styles.
import { notFound } from "next/navigation";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { gateBranchAccess } from "@/lib/branch-gate";
import { vouchers, voucherLines } from "@/db/schema/vouchers";
import { feeCategories } from "@/db/schema/fees";
import { branches } from "@/db/schema/branches";
import { institutions } from "@/db/schema/institutions";
import { students, guardians, studentGuardians } from "@/db/schema/people";
import { classes, sections } from "@/db/schema/classes";
import { VoucherPrint } from "@/components/branch/fees/voucher-print";

export default async function VoucherPrintPage({
  params,
}: {
  params: Promise<{ branchId: string; id: string }>;
}) {
  const { branchId, id } = await params;
  await gateBranchAccess(branchId, "view_fees");

  const [voucherRow] = await db
    .select({
      voucher: vouchers,
      branch: branches,
      institution: institutions,
    })
    .from(vouchers)
    .innerJoin(branches, eq(branches.id, vouchers.branchId))
    .innerJoin(institutions, eq(institutions.id, branches.institutionId))
    .where(and(eq(vouchers.id, id), eq(vouchers.branchId, branchId)))
    .limit(1);
  if (!voucherRow) notFound();

  const [studentRow] = await db
    .select({
      student: students,
      class: { id: classes.id, name: classes.name },
      section: { id: sections.id, name: sections.name },
    })
    .from(students)
    .leftJoin(classes, eq(classes.id, students.currentClassId))
    .leftJoin(sections, eq(sections.id, students.currentSectionId))
    .where(eq(students.id, voucherRow.voucher.studentId))
    .limit(1);

  const lineRows = await db
    .select({ line: voucherLines, category: feeCategories })
    .from(voucherLines)
    .innerJoin(
      feeCategories,
      eq(feeCategories.id, voucherLines.feeCategoryId),
    )
    .where(eq(voucherLines.voucherId, id))
    .orderBy(asc(voucherLines.displayOrder));

  // Father / primary guardian. We pick the primary contact, falling
  // back to the most-recently linked guardian.
  let fatherName: string | null = null;
  if (studentRow) {
    const [g] = await db
      .select({ guardian: guardians })
      .from(studentGuardians)
      .innerJoin(guardians, eq(guardians.id, studentGuardians.guardianId))
      .where(eq(studentGuardians.studentId, studentRow.student.id))
      .orderBy(
        desc(guardians.isPrimaryContact),
        desc(studentGuardians.createdAt),
      )
      .limit(1);
    if (g) fatherName = `${g.guardian.firstName} ${g.guardian.lastName}`.trim();
  }

  return (
    <VoucherPrint
      branchId={branchId}
      voucher={voucherRow.voucher}
      branch={voucherRow.branch}
      institution={voucherRow.institution}
      student={studentRow?.student ?? null}
      className={studentRow?.class?.name ?? null}
      sectionName={studentRow?.section?.name ?? null}
      fatherName={fatherName}
      lines={lineRows}
    />
  );
}
