// Branches settings page. Server gates by manage_branches; the table +
// dialogs all live in the BranchesList client component below it.
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { eq, and, asc } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { memberships } from "@/db/schema/memberships";
import { hasPermission, type Role } from "@/lib/permissions";
import { BranchesList } from "@/components/owner/settings/branches-list";

export default async function BranchesSettingsPage() {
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

  return <BranchesList />;
}
