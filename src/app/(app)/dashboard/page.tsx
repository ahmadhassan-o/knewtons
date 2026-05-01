// Placeholder dashboard. Confirms auth + tenant context: prints user name and
// the current institution if one was resolved from the host. Real navigation,
// modules, and KPIs land here next.
import { headers } from "next/headers";
import { eq, and } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { institutions } from "@/db/schema/institutions";
import { memberships } from "@/db/schema/memberships";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default async function DashboardPage() {
  const reqHeaders = await headers();
  const session = await auth.api.getSession({ headers: reqHeaders });
  const user = session!.user; // (app) layout already enforces auth

  const tenantSlug = reqHeaders.get("x-tenant-slug");
  let institutionRow: typeof institutions.$inferSelect | null = null;
  let membershipRow: typeof memberships.$inferSelect | null = null;

  if (tenantSlug) {
    const [row] = await db
      .select()
      .from(institutions)
      .where(eq(institutions.slug, tenantSlug))
      .limit(1);
    institutionRow = row ?? null;
    if (institutionRow) {
      const [m] = await db
        .select()
        .from(memberships)
        .where(
          and(
            eq(memberships.userId, user.id),
            eq(memberships.institutionId, institutionRow.id),
            eq(memberships.isActive, true),
          ),
        )
        .limit(1);
      membershipRow = m ?? null;
    }
  }

  return (
    <main className="mx-auto w-full max-w-4xl p-8">
      <h1 className="text-3xl font-semibold tracking-tight">
        Welcome, {user.name}
      </h1>
      <p className="mt-2 text-muted-foreground">
        {institutionRow
          ? `Institution: ${institutionRow.name} · role: ${membershipRow?.role ?? "no membership"}`
          : "No tenant resolved — visit your institution at <slug>.knewtons.pk."}
      </p>

      <Card className="mt-8">
        <CardHeader>
          <CardTitle>Foundation check</CardTitle>
          <CardDescription>
            If you can see this page, auth + tenant resolution are wired up.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          User id: <code>{user.id}</code>
          {institutionRow && (
            <>
              <br />
              Institution id: <code>{institutionRow.id}</code>
            </>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
