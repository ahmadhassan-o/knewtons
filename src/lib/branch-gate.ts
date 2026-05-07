// Server-only helper used by /b/<branchId>/* pages (students, staff,
// fees, attendance, etc) to gate access. Resolves
// the session, the branch + institution, and the user's effective role
// in this branch — and bails out (redirect) when any check fails. The
// branch shell layout already vetted this once; we re-check at the page
// level so direct hits to a sub-route never bypass the permission gate.
//
// Architectural note: institution `owner` role is deliberately blocked
// from the branch shell entirely. Owners look at their institution
// strategically — see /branches/<id>/summary for the read-only
// per-branch view. Platform admins (debugging a tenant) continue to
// pass through.
import "server-only";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { eq, and, asc } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { users } from "@/db/schema/auth";
import { branches } from "@/db/schema/branches";
import { memberships } from "@/db/schema/memberships";
import { hasPermission, type Role, type Permission } from "@/lib/permissions";

export type BranchGate = {
  userId: string;
  branch: typeof branches.$inferSelect;
  role: Role;
};

export async function gateBranchAccess(
  branchId: string,
  required: Permission,
): Promise<BranchGate> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) redirect("/sign-in");

  const [branch] = await db
    .select()
    .from(branches)
    .where(eq(branches.id, branchId))
    .limit(1);
  if (!branch) redirect("/dashboard?error=branch_not_found");

  const [userRow] = await db
    .select({ isPlatformAdmin: users.isPlatformAdmin, kind: users.kind })
    .from(users)
    .where(eq(users.id, session.user.id))
    .limit(1);

  // Platform admins always pass — they may be debugging a tenant.
  if (userRow?.isPlatformAdmin) {
    return { userId: session.user.id, branch, role: "owner" };
  }

  // Branch service users: synthesize role='branch_admin' if (and only
  // if) the session's branch is the one being accessed. Cross-branch
  // access for a branch session is bounced back to its own dashboard.
  if (userRow?.kind === "branch") {
    const [own] = await db
      .select({ id: branches.id })
      .from(branches)
      .where(
        and(
          eq(branches.loginUserId, session.user.id),
          eq(branches.id, branchId),
        ),
      )
      .limit(1);
    if (!own) {
      // The session belongs to a different branch — find that branch
      // and bounce back so the operator can't access another branch's
      // shell by URL fiddling.
      const [home] = await db
        .select({ id: branches.id })
        .from(branches)
        .where(eq(branches.loginUserId, session.user.id))
        .limit(1);
      if (home) redirect(`/b/${home.id}/dashboard`);
      redirect("/sign-in/branch");
    }
    if (!hasPermission("branch_admin", required)) {
      redirect(`/b/${branchId}/dashboard`);
    }
    return { userId: session.user.id, branch, role: "branch_admin" };
  }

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

  const role = (membership?.role ?? null) as Role | null;

  // Owners cannot enter the branch shell. They get the read-only
  // summary instead. (Platform admins handled above; HR continues to
  // pass through for staff-management flows.)
  if (role === "owner") {
    redirect(`/branches/${branchId}/summary`);
  }

  if (!role || !hasPermission(role, required)) {
    redirect(`/b/${branchId}/dashboard`);
  }
  return { userId: session.user.id, branch, role };
}
