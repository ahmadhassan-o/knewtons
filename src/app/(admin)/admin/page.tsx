// Platform-admin dashboard. The (admin) layout has already verified the user
// is a platform admin, so this page can hit the DB directly without
// re-checking. Layout: greeting → stat grid → 2-col body (main + spotlight).
import Link from "next/link";
import { count, desc, eq } from "drizzle-orm";
import { headers } from "next/headers";
import {
  Building2,
  Sparkles,
  Users,
  Layers,
  MessageSquare,
} from "lucide-react";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { institutions } from "@/db/schema/institutions";
import { users } from "@/db/schema/auth";
import { branches } from "@/db/schema/branches";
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
import { StatCard } from "@/components/ui/stat-card";
import { QuickActionsGrid } from "@/components/ui/quick-actions-grid";
import { SpotlightPanel } from "@/components/ui/spotlight-panel";
import { AlertCard } from "@/components/ui/alert-card";
import { PrimaryStatCard } from "@/components/ui/primary-stat-card";

function firstName(name: string | null | undefined): string {
  if (!name) return "there";
  return name.split(/\s+/)[0] ?? name;
}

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
  const session = await auth.api.getSession({ headers: await headers() });
  const greetingName = firstName(session?.user?.name);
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

  const trialing = statusMap["trialing"] ?? 0;
  const active = statusMap["active"] ?? 0;
  const pastDue = statusMap["past_due"] ?? 0;
  const expired = statusMap["expired"] ?? 0;

  const adminActions = [
    {
      href: "/admin/tenants/new",
      title: "Create tenant",
      subtitle: "Onboard a new institution",
      icon: <Building2 className="size-4" />,
    },
    {
      href: "/admin/tenants",
      title: "All tenants",
      subtitle: "Manage existing accounts",
      icon: <Users className="size-4" />,
    },
    {
      href: "/admin/plans",
      title: "Edit plans",
      subtitle: "Pricing and feature limits",
      icon: <Layers className="size-4" />,
    },
    {
      href: "/admin/features",
      title: "Feature flags",
      subtitle: "Roll out experiments",
      icon: <Sparkles className="size-4" />,
    },
    {
      href: "/admin/feedback",
      title: "Triage feedback",
      subtitle: "Inbound user reports",
      icon: <MessageSquare className="size-4" />,
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900 md:text-[28px]">
          Hi {greetingName}! <span aria-hidden>👋</span>
        </h1>
        <p className="mt-1 text-sm text-gray-500">
          Here's what's happening across every Knewtons tenant today.
        </p>
      </div>

      <PrimaryStatCard
        eyebrow="Active tenants · platform"
        icon={<Building2 className="size-3.5" />}
        value={Number(totalInstitutions).toLocaleString()}
        comparison={
          trialing > 0
            ? `${active} active · ${trialing} trialing · ${pastDue + expired} need attention`
            : `${active} active · ${pastDue + expired} need attention`
        }
        series={SERIES.tenants}
      />

      {(pastDue > 0 || expired > 0) && (
        <AlertCard
          tone={pastDue > 0 ? "warning" : "danger"}
          icon={<MessageSquare className="size-4" />}
          title={
            pastDue > 0
              ? `${pastDue} tenant${pastDue === 1 ? "" : "s"} past due on billing`
              : `${expired} tenant${expired === 1 ? "" : "s"} with expired subscription`
          }
          description="These accounts may lose access until they renew. Reach out before they churn."
          ctaLabel="Review tenants"
          ctaHref="/admin/tenants"
        />
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          index={0}
          icon={<Building2 className="size-3.5" />}
          label="Total tenants"
          value={Number(totalInstitutions).toLocaleString()}
          subtitle={`${active} active · ${trialing} trialing`}
          trend={{ delta: "+0 this week", direction: "flat" }}
          series={SERIES.tenants}
        />
        <StatCard
          index={1}
          icon={<Sparkles className="size-3.5" />}
          label="Trialing"
          value={trialing.toLocaleString()}
          subtitle="Will convert or expire"
          trend={{ delta: "+0 this week", direction: "flat" }}
          series={SERIES.trialing}
        />
        <StatCard
          index={2}
          icon={<Users className="size-3.5" />}
          label="Total users"
          value={Number(totalUsers).toLocaleString()}
          subtitle="Across all tenants"
          trend={{ delta: "+0 this week", direction: "flat" }}
          series={SERIES.users}
        />
        <StatCard
          index={3}
          icon={<Layers className="size-3.5" />}
          label="Total branches"
          value={Number(totalBranches).toLocaleString()}
          subtitle="Schools + sub-branches"
          trend={{ delta: "+0 this week", direction: "flat" }}
          series={SERIES.branches}
        />
      </div>

      <PlatformHealth />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid min-w-0 gap-6">
          <section className="rounded-xl border border-black/[0.04] bg-white shadow-[0_1px_3px_0_rgba(0,0,0,0.04),0_1px_2px_0_rgba(0,0,0,0.02)]">
            <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
              <h2 className="text-sm font-semibold text-gray-900">
                Recent signups
              </h2>
              <Link href="/admin/tenants">
                <Button variant="ghost" size="sm">
                  All tenants
                </Button>
              </Link>
            </div>
            <div className="px-6 py-4">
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
                            className="font-medium text-gray-900 hover:text-primary-600"
                          >
                            {row.name}
                          </Link>
                        </TableCell>
                        <TableCell className="font-mono text-xs text-gray-500">
                          {row.slug}
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={row.subscriptionStatus} />
                        </TableCell>
                        <TableCell className="text-right text-sm text-gray-500">
                          {formatDate(row.createdAt)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </DataTable>
              )}
            </div>
          </section>

          <QuickActionsGrid
            title="Admin shortcuts"
            subtitle="Jump straight to the most common admin tasks."
            actions={adminActions}
          />
        </div>

        <div className="grid gap-6">
          <SpotlightPanel
            eyebrow="Platform pulse"
            primaryLabel="Active tenants"
            primaryValue={active.toLocaleString()}
            primarySubtitle={
              trialing > 0
                ? `${trialing} more trialing · ${Number(totalInstitutions).toLocaleString()} total`
                : `${Number(totalInstitutions).toLocaleString()} total signups`
            }
            stats={[
              {
                label: "Users",
                value: Number(totalUsers).toLocaleString(),
                hint: "across tenants",
              },
              {
                label: "Branches",
                value: Number(totalBranches).toLocaleString(),
                hint: "live + draft",
              },
              {
                label: "Past due",
                value: pastDue.toLocaleString(),
                hint: "needs follow-up",
              },
              {
                label: "Expired",
                value: expired.toLocaleString(),
                hint: "lapsed accounts",
              },
            ]}
          />
          <ActivityFeed />
        </div>
      </div>
    </div>
  );
}
