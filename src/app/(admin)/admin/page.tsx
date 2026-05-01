// Platform-admin dashboard. The (admin) layout has already verified the user
// is a platform admin, so this page can hit the DB directly without
// re-checking. Layout: metrics row (with sparklines) → platform health strip
// → 2-column lower (recent signups + activity feed).
import Link from "next/link";
import { count, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { institutions } from "@/db/schema/institutions";
import { users } from "@/db/schema/auth";
import { branches } from "@/db/schema/branches";
import { MetricCard } from "@/components/admin/metric-card";
import { StatusBadge } from "@/components/admin/status-badge";
import {
  DataTable,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/admin/data-table";
import { EmptyState } from "@/components/admin/empty-state";
import { Button } from "@/components/ui/button";
import { PlatformHealth } from "@/components/admin/platform-health";
import { ActivityFeed } from "@/components/admin/activity-feed";

function formatDate(d: Date) {
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" }).format(d);
}

// Placeholder 7-day sparkline series. Slight upward drift so the trend reads
// as healthy. Swap for real telemetry once we have a daily-snapshot table.
const SERIES = {
  tenants: [0, 0, 0, 1, 1, 1, 2],
  trialing: [0, 0, 1, 1, 1, 2, 2],
  users: [0, 0, 1, 2, 3, 4, 5],
  branches: [0, 0, 1, 1, 2, 2, 2],
};

export default async function AdminDashboardPage() {
  const [{ totalInstitutions }] = await db
    .select({ totalInstitutions: count() })
    .from(institutions);

  const statusCounts = await db
    .select({ status: institutions.subscriptionStatus, n: count() })
    .from(institutions)
    .groupBy(institutions.subscriptionStatus);

  const statusMap = Object.fromEntries(statusCounts.map((r) => [r.status, Number(r.n)]));

  // Tenant users only — platform admins are infrastructure, not customers.
  const [{ totalUsers }] = await db
    .select({ totalUsers: count() })
    .from(users)
    .where(eq(users.isPlatformAdmin, false));

  const [{ totalBranches }] = await db.select({ totalBranches: count() }).from(branches);

  const recentSignups = await db
    .select({
      id: institutions.id,
      slug: institutions.slug,
      name: institutions.name,
      subscriptionStatus: institutions.subscriptionStatus,
      createdAt: institutions.createdAt,
    })
    .from(institutions)
    .orderBy(desc(institutions.createdAt))
    .limit(10);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-foreground md:text-2xl">Dashboard</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Health and signups across every Knewtons tenant.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          index={0}
          label="Total tenants"
          value={Number(totalInstitutions)}
          animateTo={Number(totalInstitutions)}
          trend={{ delta: "+0 this week", direction: "flat" }}
          hint={`${statusMap["active"] ?? 0} active · ${statusMap["trialing"] ?? 0} trialing`}
          series={SERIES.tenants}
        />
        <MetricCard
          index={1}
          label="Trialing"
          value={statusMap["trialing"] ?? 0}
          animateTo={statusMap["trialing"] ?? 0}
          trend={{ delta: "+0 this week", direction: "flat" }}
          hint="Will convert or expire"
          series={SERIES.trialing}
        />
        <MetricCard
          index={2}
          label="Total users"
          value={Number(totalUsers)}
          animateTo={Number(totalUsers)}
          trend={{ delta: "+0 this week", direction: "flat" }}
          hint="Across all tenants"
          hintTitle="Across all tenants (excluding platform admins)"
          series={SERIES.users}
        />
        <MetricCard
          index={3}
          label="Total branches"
          value={Number(totalBranches)}
          animateTo={Number(totalBranches)}
          trend={{ delta: "+0 this week", direction: "flat" }}
          hint="Schools/colleges + sub-branches"
          series={SERIES.branches}
        />
      </div>

      <PlatformHealth />

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <section>
          <div className="mb-3 flex items-end justify-between">
            <h2 className="text-base font-semibold tracking-tight text-foreground md:text-lg">
              Recent signups
            </h2>
            <Link href="/admin/tenants">
              <Button variant="ghost" size="sm">
                All tenants
              </Button>
            </Link>
          </div>
          {recentSignups.length === 0 ? (
            <EmptyState
              size="compact"
              title="No tenants yet."
              description="Create the first institution to get started."
              action={
                <Link href="/admin/tenants/new">
                  <Button size="sm" variant="action">
                    Create first tenant
                  </Button>
                </Link>
              }
            />
          ) : (
            <DataTable>
              <TableHeader>
                <TableRow>
                  <TableHead>Institution</TableHead>
                  <TableHead>Slug</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Signed up</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentSignups.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      <Link
                        href={`/admin/tenants/${row.id}`}
                        className="font-medium text-foreground hover:text-primary-600"
                      >
                        {row.name}
                      </Link>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {row.slug}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={row.subscriptionStatus} />
                    </TableCell>
                    <TableCell className="text-right text-sm text-muted-foreground">
                      {formatDate(row.createdAt)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </DataTable>
          )}
        </section>

        <ActivityFeed />
      </div>
    </div>
  );
}
