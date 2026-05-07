// Owner-side branch-scoped audit log. Reuses the same access model as
// /branches/<id>/summary — owner / institution-wide membership /
// branch-scoped membership / platform admin all pass.
import { redirect, notFound } from "next/navigation";
import { headers } from "next/headers";
import { and, eq, isNull, or } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { users } from "@/db/schema/auth";
import { memberships } from "@/db/schema/memberships";
import { branches } from "@/db/schema/branches";
import { BranchAuditLogView } from "@/components/branch/audit/branch-audit-log-view";

export default async function BranchAuditPage({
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

  const [userRow] = await db
    .select({ isPlatformAdmin: users.isPlatformAdmin })
    .from(users)
    .where(eq(users.id, session.user.id))
    .limit(1);
  const isPlatformAdmin = !!userRow?.isPlatformAdmin;

  if (!isPlatformAdmin) {
    const [m] = await db
      .select({ role: memberships.role, branchId: memberships.branchId })
      .from(memberships)
      .where(
        and(
          eq(memberships.userId, session.user.id),
          eq(memberships.institutionId, branch.institutionId),
          eq(memberships.isActive, true),
          or(
            eq(memberships.branchId, branchId),
            isNull(memberships.branchId),
          )!,
        ),
      )
      .limit(1);
    if (!m) redirect("/dashboard");
  }

  return (
    <BranchAuditLogView
      branchId={branchId}
      branchName={branch.name}
      backHref={`/branches/${branchId}/summary`}
    />
  );
}
