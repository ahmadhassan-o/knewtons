// Owner-facing read-only summary for a single branch. Owners cannot
// enter the operational branch shell at /b/<id>/* — they land here
// instead. Cards are read-only by design; each one footers with
// "Branch admins manage X" so the boundary is explicit.
import { redirect, notFound } from "next/navigation";
import { headers } from "next/headers";
import { and, count, eq, inArray, sql, between } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { users } from "@/db/schema/auth";
import { memberships } from "@/db/schema/memberships";
import { branches } from "@/db/schema/branches";
import { classes, sections } from "@/db/schema/classes";
import { students, staff, admissionInquiries } from "@/db/schema/people";
import { vouchers, payments } from "@/db/schema/vouchers";
import { BranchSummary } from "@/components/owner/branches/branch-summary";

export default async function BranchSummaryPage({
  params,
}: {
  params: Promise<{ branchId: string }>;
}) {
  const { branchId } = await params;
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) redirect("/sign-in");

  const [branch] = await db
    .select()
    .from(branches)
    .where(eq(branches.id, branchId))
    .limit(1);
  if (!branch) notFound();

  // Permission: owner of the institution OR platform admin. Other
  // roles (branch_admin, accountant, etc.) belong in the branch shell
  // and shouldn't see this read-only surface — punt them to /dashboard.
  const [userRow] = await db
    .select({ isPlatformAdmin: users.isPlatformAdmin })
    .from(users)
    .where(eq(users.id, session.user.id))
    .limit(1);
  const isPlatformAdmin = !!userRow?.isPlatformAdmin;

  if (!isPlatformAdmin) {
    const [m] = await db
      .select({ role: memberships.role })
      .from(memberships)
      .where(
        and(
          eq(memberships.userId, session.user.id),
          eq(memberships.institutionId, branch.institutionId),
          eq(memberships.isActive, true),
        ),
      )
      .limit(1);
    if (!m || m.role !== "owner") redirect("/dashboard");
  }

  // Calendar-month range for the "this month" stats.
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
    .toISOString()
    .slice(0, 10);
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0)
    .toISOString()
    .slice(0, 10);

  // All counts in parallel — none of them depend on each other.
  const [
    studentsRow,
    staffRow,
    inquiriesRow,
    classesRow,
    sectionsRow,
    avgRow,
    collectedRow,
    pendingRow,
    defaultersRow,
  ] = await Promise.all([
    db
      .select({ n: count() })
      .from(students)
      .where(
        and(
          eq(students.branchId, branchId),
          eq(students.admissionStatus, "enrolled"),
        ),
      ),
    db
      .select({ n: count() })
      .from(staff)
      .where(
        and(
          eq(staff.branchId, branchId),
          eq(staff.employmentStatus, "active"),
        ),
      ),
    db
      .select({ n: count() })
      .from(admissionInquiries)
      .where(
        and(
          eq(admissionInquiries.branchId, branchId),
          inArray(
            admissionInquiries.status,
            ["new", "contacted", "test_scheduled", "tested"] as const,
          ),
        ),
      ),
    db
      .select({ n: count() })
      .from(classes)
      .where(
        and(eq(classes.branchId, branchId), eq(classes.isActive, true)),
      ),
    db
      .select({ n: count() })
      .from(sections)
      .innerJoin(classes, eq(classes.id, sections.classId))
      .where(
        and(
          eq(classes.branchId, branchId),
          eq(classes.isActive, true),
          eq(sections.isActive, true),
        ),
      ),
    db
      .select({
        avg: sql<string>`coalesce(round(avg(student_count), 1), 0)`,
      })
      .from(
        sql`(
          select count(${students.id}) as student_count
          from ${sections}
          inner join ${classes} on ${classes.id} = ${sections.classId}
          left join ${students} on ${students.currentSectionId} = ${sections.id}
            and ${students.admissionStatus} = 'enrolled'
          where ${classes.branchId} = ${branchId}
            and ${classes.isActive} = true
            and ${sections.isActive} = true
          group by ${sections.id}
        ) as section_counts`,
      ),
    db
      .select({
        total: sql<string>`coalesce(sum(${payments.amount}), 0)`,
      })
      .from(payments)
      .innerJoin(vouchers, eq(vouchers.id, payments.voucherId))
      .where(
        and(
          eq(vouchers.branchId, branchId),
          eq(payments.isReversed, false),
          between(payments.paymentDate, monthStart, monthEnd),
        ),
      ),
    db
      .select({
        total: sql<string>`coalesce(sum(${vouchers.payableAmount} - ${vouchers.paidAmount}), 0)`,
      })
      .from(vouchers)
      .where(
        and(
          eq(vouchers.branchId, branchId),
          sql`${vouchers.status} not in ('paid', 'cancelled')`,
        ),
      ),
    db
      .select({
        n: sql<string>`count(distinct ${vouchers.studentId})`,
      })
      .from(vouchers)
      .where(
        and(
          eq(vouchers.branchId, branchId),
          sql`${vouchers.status} not in ('paid', 'cancelled')`,
          sql`${vouchers.dueDate} < current_date`,
        ),
      ),
  ]);

  return (
    <BranchSummary
      branch={{
        id: branch.id,
        name: branch.name,
        code: branch.code,
        address: branch.address,
        phone: branch.phone,
        email: branch.email,
        isHeadOffice: branch.isHeadOffice,
        isActive: branch.isActive,
        type: branch.type,
      }}
      stats={{
        students: Number(studentsRow[0]?.n ?? 0),
        staff: Number(staffRow[0]?.n ?? 0),
        inquiries: Number(inquiriesRow[0]?.n ?? 0),
        classes: Number(classesRow[0]?.n ?? 0),
        sections: Number(sectionsRow[0]?.n ?? 0),
        avgStudentsPerSection: Number(avgRow[0]?.avg ?? 0),
        thisMonthCollected: Number(collectedRow[0]?.total ?? 0),
        pending: Number(pendingRow[0]?.total ?? 0),
        defaulters: Number(defaultersRow[0]?.n ?? 0),
      }}
    />
  );
}
