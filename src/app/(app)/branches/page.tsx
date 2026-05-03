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
import { eq, and, asc, sql } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { memberships } from "@/db/schema/memberships";
import { branches } from "@/db/schema/branches";
import { classes } from "@/db/schema/classes";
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

  // Branch + staff-count + class-count in parallel. Staff-count is per
  // branch (memberships with this branchId) plus institution-wide staff
  // (branchId IS NULL). For now we expose just the branch-scoped count
  // because the UI label is "Staff in this branch."
  const [branchRows, staffCounts, classCounts] = await Promise.all([
    db
      .select()
      .from(branches)
      .where(eq(branches.institutionId, membership.institutionId))
      .orderBy(asc(branches.name)),
    db
      .select({
        branchId: memberships.branchId,
        n: sql<number>`count(*)::int`.as("n"),
      })
      .from(memberships)
      .where(
        and(
          eq(memberships.institutionId, membership.institutionId),
          eq(memberships.isActive, true),
        ),
      )
      .groupBy(memberships.branchId),
    db
      .select({
        branchId: classes.branchId,
        n: sql<number>`count(*)::int`.as("n"),
      })
      .from(classes)
      .where(eq(classes.isActive, true))
      .groupBy(classes.branchId),
  ]);

  const staffByBranch = new Map<string, number>();
  for (const row of staffCounts) {
    if (row.branchId) staffByBranch.set(row.branchId, Number(row.n));
  }
  const classesByBranch = new Map<string, number>();
  for (const row of classCounts) {
    if (row.branchId) classesByBranch.set(row.branchId, Number(row.n));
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
    // Operational data hasn't shipped yet — placeholder so the card UI is
    // complete. Wire to a real query when the People module lands.
    studentCount: 0,
  }));

  return <BranchesIndex branches={cards} canManage={canManage} />;
}
