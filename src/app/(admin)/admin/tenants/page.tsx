// Tenants list. Server component: pagination + search + status filter all run
// in URL params, so the page is reload-friendly. The TenantFilters component
// is the client-side form that updates the URL; AnimatedTableBody adds the
// stagger entrance on each row.
import Link from "next/link";
import { and, count, desc, eq, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { institutions } from "@/db/schema/institutions";
import { branches } from "@/db/schema/branches";
import { memberships } from "@/db/schema/memberships";
import { subscriptions, plans, subscriptionStatusEnum } from "@/db/schema/billing";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/admin/status-badge";
import {
  DataTable,
  TableHeader,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/admin/data-table";
import { EmptyState } from "@/components/admin/empty-state";
import { TenantFilters } from "@/components/admin/tenant-filters";
import {
  AnimatedTableBody,
  AnimatedTableRow,
} from "@/components/admin/animated-table-rows";
import { TenantDeleteAction } from "@/components/admin/tenant-delete-action";

const PAGE_SIZE = 25;

type SearchParams = { page?: string; q?: string; status?: string };

export default async function TenantsListPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page ?? 1) || 1);
  const search = sp.q?.trim() ?? "";
  const status = sp.status?.trim() ?? "";

  const conditions: SQL[] = [];
  if (search) {
    const term = `%${search}%`;
    conditions.push(sql`(${institutions.name} ILIKE ${term} OR ${institutions.slug} ILIKE ${term})`);
  }
  if (status && (subscriptionStatusEnum.enumValues as readonly string[]).includes(status)) {
    conditions.push(eq(institutions.subscriptionStatus, status as typeof subscriptionStatusEnum.enumValues[number]));
  }
  const where = conditions.length ? and(...conditions) : undefined;

  const [{ total }] = await db.select({ total: count() }).from(institutions).where(where);
  const totalPages = Math.max(1, Math.ceil(Number(total) / PAGE_SIZE));

  const rows = await db
    .select({
      institution: institutions,
      subscription: subscriptions,
      plan: plans,
      branchCount: sql<number>`(SELECT count(*) FROM ${branches} WHERE ${branches.institutionId} = ${institutions.id})`,
      memberCount: sql<number>`(SELECT count(*) FROM ${memberships} WHERE ${memberships.institutionId} = ${institutions.id} AND ${memberships.isActive} = true)`,
    })
    .from(institutions)
    .leftJoin(subscriptions, eq(subscriptions.institutionId, institutions.id))
    .leftJoin(plans, eq(plans.id, subscriptions.planId))
    .where(where)
    .orderBy(desc(institutions.createdAt))
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE);

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground md:text-2xl">Tenants</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {Number(total)} {Number(total) === 1 ? "institution" : "institutions"} on Knewtons.
          </p>
        </div>
        <Link href="/admin/tenants/new">
          <Button variant="action">Create new tenant</Button>
        </Link>
      </div>

      <TenantFilters initialSearch={search} initialStatus={status} />

      {rows.length === 0 ? (
        <EmptyState
          title="No tenants match these filters"
          description={
            search || status
              ? "Try clearing the search or status filter."
              : "Create the first institution to get started."
          }
          action={
            !search && !status ? (
              <Link href="/admin/tenants/new">
                <Button variant="action">Create new tenant</Button>
              </Link>
            ) : undefined
          }
        />
      ) : (
        <>
          <DataTable>
            <TableHeader>
              <TableRow>
                <TableHead>Institution</TableHead>
                <TableHead>Slug</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Branches</TableHead>
                <TableHead className="text-right">Members</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <AnimatedTableBody>
              {rows.map((row) => (
                <AnimatedTableRow key={row.institution.id}>
                  <TableCell>
                    <Link
                      href={`/admin/tenants/${row.institution.id}`}
                      className="font-medium text-foreground hover:text-primary-600"
                    >
                      {row.institution.name}
                    </Link>
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {row.institution.slug}
                  </TableCell>
                  <TableCell className="text-sm">{row.plan?.name ?? "—"}</TableCell>
                  <TableCell>
                    <StatusBadge status={row.institution.subscriptionStatus} />
                  </TableCell>
                  <TableCell className="text-right text-sm tabular-nums">
                    {Number(row.branchCount)}
                  </TableCell>
                  <TableCell className="text-right text-sm tabular-nums">
                    {Number(row.memberCount)}
                  </TableCell>
                  <TableCell className="text-right">
                    <TenantDeleteAction
                      institutionId={row.institution.id}
                      institutionName={row.institution.name}
                      subscriptionStatus={row.institution.subscriptionStatus}
                      branchCount={Number(row.branchCount)}
                      memberCount={Number(row.memberCount)}
                    />
                  </TableCell>
                </AnimatedTableRow>
              ))}
            </AnimatedTableBody>
          </DataTable>

          {totalPages > 1 && (
            <div className="flex items-center justify-between text-sm text-muted-foreground">
              <div>
                Page {page} of {totalPages}
              </div>
              <div className="flex gap-2">
                <Pager page={page} totalPages={totalPages} search={search} status={status} />
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Pager({
  page,
  totalPages,
  search,
  status,
}: {
  page: number;
  totalPages: number;
  search: string;
  status: string;
}) {
  function buildHref(target: number) {
    const params = new URLSearchParams();
    params.set("page", String(target));
    if (search) params.set("q", search);
    if (status) params.set("status", status);
    return `/admin/tenants?${params.toString()}`;
  }
  return (
    <>
      <Link href={buildHref(Math.max(1, page - 1))} aria-disabled={page === 1}>
        <Button variant="ghost" size="sm" disabled={page === 1}>
          Previous
        </Button>
      </Link>
      <Link href={buildHref(Math.min(totalPages, page + 1))} aria-disabled={page === totalPages}>
        <Button variant="ghost" size="sm" disabled={page === totalPages}>
          Next
        </Button>
      </Link>
    </>
  );
}
