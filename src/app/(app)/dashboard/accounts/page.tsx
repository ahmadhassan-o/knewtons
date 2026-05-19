// Owner-only consolidated accounts page. Same gate shape as
// /dashboard/compare — owner or platform admin only. The procedures
// themselves additionally enforce manage_branches / manage_institution
// at the server level so the API is safe even if the page gate is
// bypassed.
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { and, asc, eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { memberships } from "@/db/schema/memberships";
import { users } from "@/db/schema/auth";
import { OwnerAccounts } from "@/components/owner/accounts/owner-accounts";

export default async function OwnerAccountsPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) redirect("/sign-in");

  const [userRow] = await db
    .select({ isPlatformAdmin: users.isPlatformAdmin })
    .from(users)
    .where(eq(users.id, session.user.id))
    .limit(1);

  const [m] = await db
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

  if (!userRow?.isPlatformAdmin && (!m || m.role !== "owner")) {
    redirect("/dashboard");
  }

  return <OwnerAccounts />;
}
