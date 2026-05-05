// Branches index — the owner's gateway into a specific branch. Server
// component: pulls every branch + a few aggregate counts (staff, classes)
// in parallel so the cards can show context without an extra round-trip.
// Card click → /b/<branchId>/dashboard, where the BRANCH shell takes over.
//
// Inactive branches are tucked behind a collapsible section so they don't
// clutter the everyday view but stay reachable when the owner needs to
// reactivate or audit one.
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { eq, and, asc, between, sql } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { memberships } from "@/db/schema/memberships";
import { branches } from "@/db/schema/branches";
import { classes } from "@/db/schema/classes";
import { students, staff } from "@/db/schema/people";
import { vouchers, payments } from "@/db/schema/vouchers";
import { hasPermission, type Role } from "@/lib/permissions";
import { BranchesIndex } from "@/components/owner/branches/branches-index";

export default async function BranchesPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) redirect("/sign-in");

  const [membership] = await db
    .select({ role: memberships.role, institutionId: memberships.institutionId })
    .from(memberships)
    .where(
      and(
        eq(memberships.userId, session.user.id),
        eq(memberships.isActive, true),
      ),
    )
    .orderBy(asc(memberships.createdAt))
    .limit(1);
  if (!membership) redirect("/onboarding");

  const role = membership.role as Role;
  // The page itself only needs view_dashboard, but the "Add branch" button
  // and inline actions need manage_branches — pass the flag through to the
  // client component so it can adapt.
  const canManage = hasPermission(role, "manage_branches");

  // Calendar-month bounds for the "this month collected" stat.
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
    .toISOString()
    .slice(0, 10);
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0)
    .toISOString()
    .slice(0, 10);

  // Pull every branch + per-branch aggregates in parallel. Each
  // group-by joins through to its parent table so we only ship rows
  // for branches in this institution.
  const [branchRows, staffCounts, classCounts, studentCounts, collectionSums] =
    await Promise.all([
      db
        .select()
        .from(branches)
        .where(eq(branches.institutionId, membership.institutionId))
        .orderBy(asc(branches.name)),
      db
        .select({
          branchId: staff.branchId,
          n: sql<number>`count(*)::int`.as("n"),
        })
        .from(staff)
        .where(
          and(
            eq(staff.institutionId, membership.institutionId),
            eq(staff.employmentStatus, "active"),
          ),
        )
        .groupBy(staff.branchId),
      db
        .select({
          branchId: classes.branchId,
          n: sql<number>`count(*)::int`.as("n"),
        })
        .from(classes)
        .innerJoin(branches, eq(branches.id, classes.branchId))
        .where(
          and(
            eq(classes.isActive, true),
            eq(branches.institutionId, membership.institutionId),
          ),
        )
        .groupBy(classes.branchId),
      db
        .select({
          branchId: students.branchId,
          n: sql<number>`count(*)::int`.as("n"),
        })
        .from(students)
        .innerJoin(branches, eq(branches.id, students.branchId))
        .where(
          and(
            eq(students.admissionStatus, "enrolled"),
            eq(branches.institutionId, membership.institutionId),
          ),
        )
        .groupBy(students.branchId),
      db
        .select({
          branchId: vouchers.branchId,
          total: sql<string>`coalesce(sum(${payments.amount}), 0)`.as(
            "total",
          ),
        })
        .from(payments)
        .innerJoin(vouchers, eq(vouchers.id, payments.voucherId))
        .innerJoin(branches, eq(branches.id, vouchers.branchId))
        .where(
          and(
            eq(branches.institutionId, membership.institutionId),
            eq(payments.isReversed, false),
            between(payments.paymentDate, monthStart, monthEnd),
          ),
        )
        .groupBy(vouchers.branchId),
    ]);

  const staffByBranch = new Map<string, number>();
  for (const row of staffCounts) {
    if (row.branchId) staffByBranch.set(row.branchId, Number(row.n));
  }
  const classesByBranch = new Map<string, number>();
  for (const row of classCounts) {
    if (row.branchId) classesByBranch.set(row.branchId, Number(row.n));
  }
  const studentsByBranch = new Map<string, number>();
  for (const row of studentCounts) {
    if (row.branchId) studentsByBranch.set(row.branchId, Number(row.n));
  }
  const collectionByBranch = new Map<string, number>();
  for (const row of collectionSums) {
    if (row.branchId) collectionByBranch.set(row.branchId, Number(row.total));
  }

  // Sort: head office first, then alphabetical. Filter into active /
  // inactive in the client component.
  const ordered = [...branchRows].sort((a, b) => {
    if (a.isHeadOffice !== b.isHeadOffice) {
      return a.isHeadOffice ? -1 : 1;
    }
    return a.name.localeCompare(b.name);
  });

  const cards = ordered.map((b) => ({
    id: b.id,
    name: b.name,
    code: b.code,
    address: b.address,
    isHeadOffice: b.isHeadOffice,
    isActive: b.isActive,
    staffCount: staffByBranch.get(b.id) ?? 0,
    classCount: classesByBranch.get(b.id) ?? 0,
    studentCount: studentsByBranch.get(b.id) ?? 0,
    thisMonthCollection: collectionByBranch.get(b.id) ?? 0,
  }));

  return <BranchesIndex branches={cards} canManage={canManage} />;
}
