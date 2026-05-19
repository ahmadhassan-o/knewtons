// Printable payslip page. Server component fetches the resolved
// payslip + staff + branch + institution and hands it to the client
// component. componentsSnapshot from the DB drives the breakdown so
// historic payslips stay stable.
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { gateBranchAccess } from "@/lib/branch-gate";
import { salaryPayments } from "@/db/schema/accounts";
import { branches } from "@/db/schema/branches";
import { institutions } from "@/db/schema/institutions";
import { staff } from "@/db/schema/people";
import { PayslipPrint } from "@/components/branch/accounts/payslip-print";

export default async function PayslipPrintPage({
  params,
}: {
  params: Promise<{ branchId: string; payslipId: string }>;
}) {
  const { branchId, payslipId } = await params;
  await gateBranchAccess(branchId, "view_fees");

  const [row] = await db
    .select({
      payslip: salaryPayments,
      staff: staff,
      branch: branches,
      institution: institutions,
    })
    .from(salaryPayments)
    .innerJoin(staff, eq(staff.id, salaryPayments.staffId))
    .innerJoin(branches, eq(branches.id, salaryPayments.branchId))
    .innerJoin(institutions, eq(institutions.id, branches.institutionId))
    .where(
      and(
        eq(salaryPayments.id, payslipId),
        eq(salaryPayments.branchId, branchId),
      ),
    )
    .limit(1);
  if (!row) notFound();

  return (
    <PayslipPrint
      branchId={branchId}
      payslip={row.payslip}
      staff={row.staff}
      branch={row.branch}
      institution={row.institution}
    />
  );
}
