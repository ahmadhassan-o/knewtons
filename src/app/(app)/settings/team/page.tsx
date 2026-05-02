// Team settings page. Server gates by manage_team and prefetches the
// active branches + current user role for the client list to use as
// initial state. The list itself runs everything else through tRPC.
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { eq, and, asc } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { memberships } from "@/db/schema/memberships";
import { branches } from "@/db/schema/branches";
import { hasPermission, type Role } from "@/lib/permissions";
import { TeamList } from "@/components/owner/settings/team-list";

export default async function TeamSettingsPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) redirect("/sign-in");

  const [membership] = await db
    .select({
      role: memberships.role,
      institutionId: memberships.institutionId,
    })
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
  if (!hasPermission(membership.role as Role, "manage_team")) {
    redirect("/dashboard");
  }

  const branchRows = await db
    .select({
      id: branches.id,
      name: branches.name,
      code: branches.code,
      isHeadOffice: branches.isHeadOffice,
    })
    .from(branches)
    .where(
      and(
        eq(branches.institutionId, membership.institutionId),
        eq(branches.isActive, true),
      ),
    )
    .orderBy(asc(branches.name));
  // Head office to the top.
  const ordered = branchRows.sort(
    (a, b) => Number(b.isHeadOffice) - Number(a.isHeadOffice),
  );

  return (
    <TeamList
      branches={ordered}
      currentUserId={session.user.id}
      currentUserRole={membership.role as Role}
    />
  );
}
