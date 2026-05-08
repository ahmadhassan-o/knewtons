// Tenant detail. Server-fetches the institution, subscription, plan, branches,
// and members; client-side action buttons live in TenantActions.
import { notFound } from "next/navigation";
import Link from "next/link";
import { eq, asc, and } from "drizzle-orm";
import { db } from "@/db";
import { institutions } from "@/db/schema/institutions";
import { branches } from "@/db/schema/branches";
import { memberships } from "@/db/schema/memberships";
import { users } from "@/db/schema/auth";
import { subscriptions, plans } from "@/db/schema/billing";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/admin/status-badge";
import {
  DataTable,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/admin/data-table";
import { TenantActions } from "@/components/admin/tenant-actions";
import { BranchTypeAction } from "@/components/admin/branch-type-action";

function fmtDate(d: Date | null | undefined) {
  if (!d) return "—";
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" }).format(d);
}

export default async function TenantDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const [institution] = await db.select().from(institutions).where(eq(institutions.id, id)).limit(1);
  if (!institution) notFound();

  const [subscription] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.institutionId, institution.id))
    .limit(1);

  const plan = subscription
    ? (await db.select().from(plans).where(eq(plans.id, subscription.planId)).limit(1))[0]
    : null;

  const branchRows = await db
    .select()
    .from(branches)
    .where(eq(branches.institutionId, institution.id))
    .orderBy(asc(branches.createdAt));

  const memberRows = await db
    .select({
      id: memberships.id,
      role: memberships.role,
      isActive: memberships.isActive,
      createdAt: memberships.createdAt,
      userName: users.name,
      userEmail: users.email,
    })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(eq(memberships.institutionId, institution.id))
    .orderBy(asc(memberships.createdAt));

  const allPlans = await db.select().from(plans).orderBy(asc(plans.displayOrder));

  return (
    <div className="space-y-8">
      <div className="flex items-end justify-between">
        <div>
          <Link href="/admin/tenants" className="text-xs text-muted-foreground hover:text-primary-600">
            ← All tenants
          </Link>
          <h1 className="mt-1 text-xl font-bold tracking-tight text-foreground md:text-2xl">
            {institution.name}
          </h1>
          <div className="mt-1 flex items-center gap-3 text-sm text-muted-foreground">
            <span className="font-mono">{institution.slug}.knewtons.pk</span>
            {institution.customDomain && (
              <>
                <span>·</span>
                <span className="font-mono">{institution.customDomain}</span>
              </>
            )}
            <span>·</span>
            <StatusBadge status={institution.subscriptionStatus} />
          </div>
        </div>
        <TenantActions
          institutionId={institution.id}
          institutionName={institution.name}
          currentStatus={institution.subscriptionStatus}
          currentPlanCode={plan?.code ?? ""}
          plans={allPlans.map((p) => ({ code: p.code, name: p.name }))}
        />
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Subscription</CardTitle>
            {plan && <CardDescription>On the {plan.name} plan.</CardDescription>}
          </CardHeader>
          <CardContent>
            {!subscription ? (
              <p className="text-sm text-muted-foreground">No subscription record.</p>
            ) : (
              <dl className="grid grid-cols-2 gap-y-2 text-sm">
                <dt className="text-muted-foreground">Status</dt>
                <dd>
                  <StatusBadge status={subscription.status} />
                </dd>
                <dt className="text-muted-foreground">Plan</dt>
                <dd className="text-foreground">{plan?.name ?? "—"}</dd>
                <dt className="text-muted-foreground">Trial ends</dt>
                <dd className="text-foreground">{fmtDate(subscription.trialEndsAt)}</dd>
                <dt className="text-muted-foreground">Period end</dt>
                <dd className="text-foreground">{fmtDate(subscription.currentPeriodEnd)}</dd>
                <dt className="text-muted-foreground">Cancelled</dt>
                <dd className="text-foreground">{fmtDate(subscription.cancelledAt)}</dd>
                {subscription.notes && (
                  <>
                    <dt className="col-span-2 mt-2 text-xs uppercase tracking-wider text-muted-foreground">Notes</dt>
                    <dd className="col-span-2 whitespace-pre-line text-sm text-foreground">{subscription.notes}</dd>
                  </>
                )}
              </dl>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Institution</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-y-2 text-sm">
              <dt className="text-muted-foreground">ID</dt>
              <dd className="font-mono text-xs text-foreground">{institution.id}</dd>
              <dt className="text-muted-foreground">Slug</dt>
              <dd className="font-mono text-xs text-foreground">{institution.slug}</dd>
              <dt className="text-muted-foreground">Custom domain</dt>
              <dd className="font-mono text-xs text-foreground">
                {institution.customDomain ?? "—"}
                {institution.customDomain && institution.customDomainVerifiedAt
                  ? " (verified)"
                  : institution.customDomain
                    ? " (unverified)"
                    : ""}
              </dd>
              <dt className="text-muted-foreground">Status</dt>
              <dd className="text-foreground">{institution.status}</dd>
              <dt className="text-muted-foreground">Created</dt>
              <dd className="text-foreground">{fmtDate(institution.createdAt)}</dd>
            </dl>
          </CardContent>
        </Card>
      </div>

      <section>
        <h2 className="mb-3 text-base font-semibold tracking-tight text-foreground md:text-lg">
          Branches ({branchRows.length})
        </h2>
        {branchRows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No branches.</p>
        ) : (
          <DataTable>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Code</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Type</TableHead>
                <TableHead className="text-right">Created</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {branchRows.map((b) => (
                <TableRow key={b.id}>
                  <TableCell className="font-medium text-foreground">{b.name}</TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">{b.code}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {b.isHeadOffice ? "Head office" : "Branch"}
                  </TableCell>
                  <TableCell className="text-sm text-foreground capitalize">
                    {b.type}
                  </TableCell>
                  <TableCell className="text-right text-sm text-muted-foreground">{fmtDate(b.createdAt)}</TableCell>
                  <TableCell className="text-right">
                    <BranchTypeAction
                      branchId={b.id}
                      branchName={b.name}
                      currentType={b.type}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </DataTable>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-base font-semibold tracking-tight text-foreground md:text-lg">
          Members ({memberRows.length})
        </h2>
        {memberRows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No members.</p>
        ) : (
          <DataTable>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Active</TableHead>
                <TableHead className="text-right">Joined</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {memberRows.map((m) => (
                <TableRow key={m.id}>
                  <TableCell className="font-medium text-foreground">{m.userName}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{m.userEmail}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{m.role}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{m.isActive ? "Yes" : "No"}</TableCell>
                  <TableCell className="text-right text-sm text-muted-foreground">{fmtDate(m.createdAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </DataTable>
        )}
      </section>
    </div>
  );
}
