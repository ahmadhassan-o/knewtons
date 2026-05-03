// Branch creation wizard. Lives under the owner shell because adding a
// new branch is an institution-wide action; the wizard collects branch
// info, an optional class structure, and finishes with a summary that
// links into the new branch's dashboard.
//
// Server gate mirrors /settings/branches: we re-resolve the user's role
// and bounce non-managers back to the owner dashboard. Everything else
// runs client-side via the BranchWizard component.
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { eq, and, asc } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { memberships } from "@/db/schema/memberships";
import { hasPermission, type Role } from "@/lib/permissions";
import { BranchWizard } from "@/components/owner/settings/branch-wizard";

export default async function NewBranchWizardPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) redirect("/sign-in");

  const [membership] = await db
    .select({ role: memberships.role })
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
  if (!hasPermission(membership.role as Role, "manage_branches")) {
    redirect("/dashboard");
  }

  return <BranchWizard />;
}
