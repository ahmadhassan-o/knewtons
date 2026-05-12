// Class management for a branch. Server component verifies the user can
// manage students in this institution (branch admins hold this); the
// client list owns CRUD via the class / section routers and wraps the
// dialogs.
//
// The branch shell layout already enforced session + branch + access +
// subscription, so we trust ctx here and only re-check the permission
// the page itself needs (manage_students — kept in lockstep with the
// class / section router gates).
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { eq, and, asc } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { branches } from "@/db/schema/branches";
import { memberships } from "@/db/schema/memberships";
import { hasPermission, type Role } from "@/lib/permissions";
import { ClassesList } from "@/components/branch/settings/classes-list";

export default async function BranchClassesPage({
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
  if (!branch) redirect("/dashboard?error=branch_not_found");

  // Role lookup against the branch's institution. The branch layout has
  // already vetted access; we check manage_students before showing the
  // CRUD-heavy UI (kept in lockstep with the class / section router
  // gates so the UI doesn't render for callers the API will reject).
  const [membership] = await db
    .select({ role: memberships.role })
    .from(memberships)
    .where(
      and(
        eq(memberships.userId, session.user.id),
        eq(memberships.institutionId, branch.institutionId),
        eq(memberships.isActive, true),
      ),
    )
    .orderBy(asc(memberships.createdAt))
    .limit(1);

  const role = (membership?.role ?? "owner") as Role;
  if (!hasPermission(role, "manage_students")) {
    redirect(`/b/${branchId}/dashboard`);
  }

  return <ClassesList branchId={branchId} branchName={branch.name} />;
}
