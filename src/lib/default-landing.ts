// Where a user should land after sign-in. Centralised because three callers
// need it: the sign-in client form (after authClient.signIn.email), the
// /dashboard server page (so a branch-scoped user typing the URL gets
// punted to /b/<id>/dashboard), and any future "deep link → resolve role"
// redirect.
//
// Order matters — platform admin > owner-shell roles > branch-scoped roles
// > orphan. We always pick the FIRST active membership ordered by createdAt
// so the answer is stable across requests for users that hold several.
import { eq, and, asc } from "drizzle-orm";
import { memberships } from "@/db/schema/memberships";
import { branches } from "@/db/schema/branches";
import { users } from "@/db/schema/auth";
import type { db as DB } from "@/db";

// Roles that operate on the institution-wide owner shell rather than a
// specific branch. HR is here even though they don't have manage_branches —
// they need to see Team across all branches, not just one.
const OWNER_SHELL_ROLES = new Set(["owner", "hr"]);

export async function getDefaultLandingPath(
  database: typeof DB,
  userId: string,
  isPlatformAdmin: boolean,
): Promise<string> {
  if (isPlatformAdmin) return "/admin";

  // Branch service users: skip the membership lookup and resolve via
  // branches.login_user_id. Bounces them to their branch shell so a
  // branch admin who hits / or /sign-in lands in /b/<id>/dashboard.
  const [u] = await database
    .select({ kind: users.kind })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (u?.kind === "branch") {
    const [b] = await database
      .select({ id: branches.id })
      .from(branches)
      .where(eq(branches.loginUserId, userId))
      .limit(1);
    if (b) return `/b/${b.id}/dashboard`;
    return "/sign-in/branch";
  }

  const rows = await database
    .select({
      id: memberships.id,
      role: memberships.role,
      branchId: memberships.branchId,
    })
    .from(memberships)
    .where(
      and(
        eq(memberships.userId, userId),
        eq(memberships.isActive, true),
      ),
    )
    .orderBy(asc(memberships.createdAt));

  if (rows.length === 0) return "/onboarding";

  // Owner / HR — institution-wide shell. They never need a branch param at
  // sign-in even if their membership row happens to carry one.
  const ownerShell = rows.find((m) => OWNER_SHELL_ROLES.has(m.role));
  if (ownerShell) return "/dashboard";

  // Branch-scoped role with a branch assignment → drop them in their branch.
  const branchScoped = rows.find((m) => m.branchId);
  if (branchScoped) return `/b/${branchScoped.branchId}/dashboard`;

  // Institution-wide non-owner membership (rare — e.g. an academic
  // coordinator at HQ scope). Send to the owner shell where they'll see a
  // permission-filtered nav.
  return "/dashboard";
}
