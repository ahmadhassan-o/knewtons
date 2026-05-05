// Owner-only audit log surface. Filters live in URL query params so
// shared links survive page reloads and the export-CSV button can read
// them off the URL.
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { eq, and, asc } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { memberships } from "@/db/schema/memberships";
import { users } from "@/db/schema/auth";
import { AuditLogView } from "@/components/owner/audit/audit-log-view";

export default async function AuditPage() {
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

  return <AuditLogView />;
}
