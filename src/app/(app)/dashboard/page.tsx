// Placeholder owner dashboard. The (app) layout already enforced auth +
// subscription + onboarding-completed; this page just renders a friendly
// welcome until Prompt 7 builds the real dashboard with KPIs, navigation,
// and module entry points.
import { headers } from "next/headers";
import Link from "next/link";
import { eq, and, asc } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { institutions } from "@/db/schema/institutions";
import { memberships } from "@/db/schema/memberships";
import { users } from "@/db/schema/auth";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowRight, Building2 } from "lucide-react";

export default async function DashboardPage() {
  const reqHeaders = await headers();
  const session = await auth.api.getSession({ headers: reqHeaders });
  const user = session!.user;

  const [userRow] = await db
    .select({ isPlatformAdmin: users.isPlatformAdmin })
    .from(users)
    .where(eq(users.id, user.id))
    .limit(1);
  const isPlatformAdmin = !!userRow?.isPlatformAdmin;

  // Resolve institution: prefer the host-derived tenant header set by the
  // proxy, fall back to the user's first active membership (mirrors the
  // (app) layout's resolution).
  const tenantSlug = reqHeaders.get("x-tenant-slug");
  let institutionRow: typeof institutions.$inferSelect | null = null;

  if (tenantSlug) {
    const [row] = await db
      .select()
      .from(institutions)
      .where(eq(institutions.slug, tenantSlug))
      .limit(1);
    institutionRow = row ?? null;
  }
  if (!institutionRow) {
    const [m] = await db
      .select({ institutionId: memberships.institutionId })
      .from(memberships)
      .where(and(eq(memberships.userId, user.id), eq(memberships.isActive, true)))
      .orderBy(asc(memberships.createdAt))
      .limit(1);
    if (m) {
      const [row] = await db
        .select()
        .from(institutions)
        .where(eq(institutions.id, m.institutionId))
        .limit(1);
      institutionRow = row ?? null;
    }
  }

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <div className="flex items-start gap-4">
        <div className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary-100 text-primary-700">
          <Building2 className="size-6" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Welcome to {institutionRow?.name ?? "your institution"}, {user.name.split(" ")[0]}.
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {institutionRow ? `${institutionRow.slug}.knewtons.pk` : "Owner dashboard"}
          </p>
        </div>
      </div>

      <Card className="mt-8">
        <CardHeader>
          <CardTitle>Owner dashboard coming soon</CardTitle>
          <CardDescription>
            We're building the full dashboard — KPIs, branch overview, fee defaulters, exam
            schedule, and quick actions. For now your institution is provisioned and ready
            for data import.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          {isPlatformAdmin ? (
            <p>
              You're a platform admin. Use the{" "}
              <Link href="/admin" className="font-medium text-primary-600 hover:text-primary-700 hover:underline">
                /admin
              </Link>{" "}
              tools to manage tenants, plans, and features.
            </p>
          ) : (
            <p>
              Your 14-day trial is active — explore the platform freely. Need help?
              Email{" "}
              <a
                href="mailto:hello@knewtons.pk"
                className="font-medium text-primary-600 hover:text-primary-700 hover:underline"
              >
                hello@knewtons.pk
              </a>
              .
            </p>
          )}
        </CardContent>
      </Card>

      {isPlatformAdmin && (
        <div className="mt-6">
          <Link href="/admin">
            <Button variant="action">
              Open platform admin <ArrowRight className="size-4" />
            </Button>
          </Link>
        </div>
      )}
    </main>
  );
}
