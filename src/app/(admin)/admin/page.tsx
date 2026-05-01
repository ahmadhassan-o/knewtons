// Platform-admin dashboard. The (admin) layout has already verified the user is
// a platform admin, so this page can hit the DB directly without re-checking.
import Link from "next/link";
import { count, desc } from "drizzle-orm";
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

function formatDate(d: Date) {
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" }).format(d);
}

export default async function AdminDashboardPage() {
  const [{ totalInstitutions }] = await db
    .select({ totalInstitutions: count() })
    .from(institutions);

  const statusCounts = await db
    .select({ status: institutions.subscriptionStatus, n: count() })
    .from(institutions)
    .groupBy(institutions.subscriptionStatus);

  const statusMap = Object.fromEntries(statusCounts.map((r) => [r.status, Number(r.n)]));

  const [{ totalUsers }] = await db.select({ totalUsers: count() }).from(users);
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
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Dashboard</h1>
        <p className="mt-1 text-sm text-slate-500">
          Health and signups across every Knewtons tenant.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Total tenants"
          value={Number(totalInstitutions)}
          hint={`${statusMap["active"] ?? 0} active · ${statusMap["trialing"] ?? 0} trialing`}
        />
        <MetricCard
          label="Trialing"
          value={statusMap["trialing"] ?? 0}
          hint="Will convert or expire"
        />
        <MetricCard
          label="Total users"
          value={Number(totalUsers)}
          hint="Across all tenants"
        />
        <MetricCard
          label="Total branches"
          value={Number(totalBranches)}
          hint="Schools/colleges + sub-branches"
        />
      </div>

      <section>
        <div className="mb-3 flex items-end justify-between">
          <h2 className="text-base font-semibold text-slate-900">Recent signups</h2>
          <Link href="/admin/tenants">
            <Button variant="outline" size="sm">All tenants</Button>
          </Link>
        </div>
        {recentSignups.length === 0 ? (
          <EmptyState
            title="No tenants yet"
            description="Create the first institution to get started."
            action={
              <Link href="/admin/tenants/new">
                <Button>Create new tenant</Button>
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
                      className="font-medium text-slate-900 hover:text-indigo-700"
                    >
                      {row.name}
                    </Link>
                  </TableCell>
                  <TableCell className="font-mono text-xs text-slate-600">{row.slug}</TableCell>
                  <TableCell>
                    <StatusBadge status={row.subscriptionStatus} />
                  </TableCell>
                  <TableCell className="text-right text-sm text-slate-500">
                    {formatDate(row.createdAt)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </DataTable>
        )}
      </section>
    </div>
  );
}
