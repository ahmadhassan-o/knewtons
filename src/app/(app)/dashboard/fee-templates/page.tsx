// Owner-only fee-templates surface. Lists institution templates and
// owns the create / edit / apply-to-class dialogs.
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { eq, and, asc } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { memberships } from "@/db/schema/memberships";
import { users } from "@/db/schema/auth";
import { FeeTemplatesList } from "@/components/owner/fee-templates/fee-templates-list";

export default async function FeeTemplatesPage() {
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

  return <FeeTemplatesList />;
}
