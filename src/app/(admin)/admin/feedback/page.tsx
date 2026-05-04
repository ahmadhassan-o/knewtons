// Feedback list. Server component: filter/pagination state lives in URL
// params so reload-friendly. Stats cards at the top, filters bar, table.
//
// Why server-side instead of trpc on the client: the admin layout has
// already verified isPlatformAdmin, and the queries are simple enough
// that fetching here keeps the first paint fast and lets us share the
// shape with the table without TanStack-Query plumbing on a page that
// rarely refetches.
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  and,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  or,
  type SQL,
} from "drizzle-orm";
import { formatDistanceToNow } from "date-fns";
import { db } from "@/db";
import { feedback } from "@/db/schema/feedback";
import { users } from "@/db/schema/auth";
import { institutions } from "@/db/schema/institutions";
import { Button } from "@/components/ui/button";
import {
  DataTable,
  TableHeader,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/admin/data-table";
import {
  AnimatedTableBody,
  AnimatedTableRow,
} from "@/components/admin/animated-table-rows";
import { EmptyState } from "@/components/admin/empty-state";
import { MetricCard } from "@/components/admin/metric-card";
import { FeedbackFilters } from "@/components/admin/feedback-filters";
import {
  TypeBadge,
  StatusPill,
  SeverityPill,
  type FeedbackType,
  type FeedbackStatus,
  type FeedbackSeverity,
} from "@/components/admin/feedback-badges";

const PAGE_SIZE = 25;

const TYPE_VALUES: FeedbackType[] = ["bug", "feature", "feedback"];
const STATUS_VALUES: FeedbackStatus[] = [
  "new",
  "in_progress",
  "resolved",
  "wont_fix",
];
const SEVERITY_VALUES: FeedbackSeverity[] = ["low", "medium", "high", "critical"];

type SearchParams = {
  page?: string;
  type?: string;
  status?: string;
  severity?: string;
  q?: string;
};

export default async function FeedbackListPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const sp = await searchParams;

  const page = Math.max(1, Number(sp.page ?? 1) || 1);
  const search = sp.q?.trim() ?? "";
  const typeRaw = sp.type ?? "";
  const statusRaw = sp.status ?? "";
  const severityRaw = sp.severity ?? "";

  // Validate the URL params against the enum so a hand-crafted URL
  // can't bypass the filter.
  const type = TYPE_VALUES.includes(typeRaw as FeedbackType)
    ? (typeRaw as FeedbackType)
    : null;
  const status = STATUS_VALUES.includes(statusRaw as FeedbackStatus)
    ? (statusRaw as FeedbackStatus)
    : null;
  const severity = SEVERITY_VALUES.includes(severityRaw as FeedbackSeverity)
    ? (severityRaw as FeedbackSeverity)
    : null;

  const conditions: SQL[] = [];
  if (type) conditions.push(eq(feedback.type, type));
  if (status) conditions.push(eq(feedback.status, status));
  if (severity) conditions.push(eq(feedback.severity, severity));
  if (search) {
    const term = `%${search}%`;
    const cond = or(
      ilike(feedback.title, term),
      ilike(feedback.description, term),
    );
    if (cond) conditions.push(cond);
  }
  const where = conditions.length ? and(...conditions) : undefined;

  const [{ total }] = await db
    .select({ total: count() })
    .from(feedback)
    .where(where);
  const totalPages = Math.max(1, Math.ceil(Number(total) / PAGE_SIZE));
  if (page > 1 && page > totalPages) notFound();

  const rows = await db
    .select({
      feedback,
      submitter: {
        id: users.id,
        name: users.name,
        email: users.email,
        image: users.image,
      },
      institution: {
        id: institutions.id,
        name: institutions.name,
        slug: institutions.slug,
      },
    })
    .from(feedback)
    .leftJoin(users, eq(users.id, feedback.userId))
    .leftJoin(institutions, eq(institutions.id, feedback.institutionId))
    .where(where)
    .orderBy(desc(feedback.createdAt))
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE);

  const stats = await loadStats();

  return (
    <div className="space-y-6">
      <header className="flex items-end justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground md:text-2xl">
            Feedback
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {Number(total)} total submission{Number(total) === 1 ? "" : "s"}.
          </p>
        </div>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Total New"
          value={stats.newTotal}
          animateTo={stats.newTotal}
          index={0}
          hint="Status = new"
        />
        <MetricCard
          label="Bugs Open"
          value={stats.bugsOpen}
          animateTo={stats.bugsOpen}
          index={1}
          hint="New + in progress"
        />
        <MetricCard
          label="Features Open"
          value={stats.featuresOpen}
          animateTo={stats.featuresOpen}
          index={2}
          hint="New + in progress"
        />
        <MetricCard
          label="Resolved this month"
          value={stats.resolvedThisMonth}
          animateTo={stats.resolvedThisMonth}
          index={3}
          hint="Resolved or won't fix"
        />
      </section>

      <FeedbackFilters
        initialType={typeRaw}
        initialStatus={statusRaw}
        initialSeverity={severityRaw}
        initialSearch={search}
      />

      {rows.length === 0 ? (
        <EmptyState
          title="No feedback matches these filters"
          description={
            type || status || severity || search
              ? "Try clearing one of the filters."
              : "Once users start sending feedback, it'll show up here."
          }
        />
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden lg:block">
            <DataTable>
              <TableHeader>
                <TableRow>
                  <TableHead>Type</TableHead>
                  <TableHead>Title</TableHead>
                  <TableHead>Submitter</TableHead>
                  <TableHead>Institution</TableHead>
                  <TableHead>Severity</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Created</TableHead>
                </TableRow>
              </TableHeader>
              <AnimatedTableBody>
                {rows.map((row) => (
                  <AnimatedTableRow key={row.feedback.id}>
                    <TableCell>
                      <TypeBadge type={row.feedback.type as FeedbackType} />
                    </TableCell>
                    <TableCell>
                      <Link
                        href={`/admin/feedback/${row.feedback.id}`}
                        className="font-medium text-foreground hover:text-primary-600"
                      >
                        <span className="line-clamp-1 max-w-[40ch]">
                          {row.feedback.title}
                        </span>
                      </Link>
                    </TableCell>
                    <TableCell className="text-sm">
                      {row.submitter ? (
                        <div className="flex flex-col">
                          <span className="text-foreground">
                            {row.submitter.name}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {row.submitter.email}
                          </span>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-sm">
                      {row.institution ? (
                        <Link
                          href={`/admin/tenants/${row.institution.id}`}
                          className="text-foreground hover:text-primary-600"
                        >
                          {row.institution.name}
                        </Link>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {row.feedback.type === "bug" && row.feedback.severity ? (
                        <SeverityPill
                          severity={row.feedback.severity as FeedbackSeverity}
                        />
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <StatusPill
                        status={row.feedback.status as FeedbackStatus}
                      />
                    </TableCell>
                    <TableCell className="text-right text-xs text-muted-foreground tabular-nums">
                      {formatDistanceToNow(row.feedback.createdAt, {
                        addSuffix: true,
                      })}
                    </TableCell>
                  </AnimatedTableRow>
                ))}
              </AnimatedTableBody>
            </DataTable>
          </div>

          {/* Mobile / tablet card view */}
          <div className="grid gap-2 lg:hidden">
            {rows.map((row) => (
              <Link
                key={row.feedback.id}
                href={`/admin/feedback/${row.feedback.id}`}
                className="block rounded-xl border border-admin bg-card p-4 transition-colors hover:border-primary-300"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <TypeBadge type={row.feedback.type as FeedbackType} />
                      <StatusPill
                        status={row.feedback.status as FeedbackStatus}
                      />
                      {row.feedback.type === "bug" && row.feedback.severity && (
                        <SeverityPill
                          severity={row.feedback.severity as FeedbackSeverity}
                        />
                      )}
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-sm font-medium text-foreground">
                      {row.feedback.title}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {row.submitter?.name ?? "—"}
                      {row.institution ? ` · ${row.institution.name}` : ""}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {formatDistanceToNow(row.feedback.createdAt, {
                      addSuffix: true,
                    })}
                  </span>
                </div>
              </Link>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between text-sm text-muted-foreground">
              <div>
                Page {page} of {totalPages}
              </div>
              <div className="flex gap-2">
                <Pager
                  page={page}
                  totalPages={totalPages}
                  type={typeRaw}
                  status={statusRaw}
                  severity={severityRaw}
                  search={search}
                />
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

async function loadStats(): Promise<{
  newTotal: number;
  bugsOpen: number;
  featuresOpen: number;
  resolvedThisMonth: number;
}> {
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const [openByType, [{ newTotal }], [{ resolvedThisMonth }]] = await Promise.all([
    db
      .select({ type: feedback.type, n: count() })
      .from(feedback)
      .where(inArray(feedback.status, ["new", "in_progress"] as const))
      .groupBy(feedback.type),
    db
      .select({ newTotal: count() })
      .from(feedback)
      .where(eq(feedback.status, "new")),
    db
      .select({ resolvedThisMonth: count() })
      .from(feedback)
      .where(
        and(
          inArray(feedback.status, ["resolved", "wont_fix"] as const),
          gte(feedback.resolvedAt, monthStart),
        ),
      ),
  ]);

  const open: Partial<Record<FeedbackType, number>> = {};
  for (const row of openByType) open[row.type as FeedbackType] = Number(row.n);

  return {
    newTotal: Number(newTotal),
    bugsOpen: open.bug ?? 0,
    featuresOpen: open.feature ?? 0,
    resolvedThisMonth: Number(resolvedThisMonth),
  };
}

function Pager({
  page,
  totalPages,
  type,
  status,
  severity,
  search,
}: {
  page: number;
  totalPages: number;
  type: string;
  status: string;
  severity: string;
  search: string;
}) {
  function buildHref(target: number) {
    const params = new URLSearchParams();
    params.set("page", String(target));
    if (type) params.set("type", type);
    if (status) params.set("status", status);
    if (severity) params.set("severity", severity);
    if (search) params.set("q", search);
    return `/admin/feedback?${params.toString()}`;
  }
  return (
    <>
      <Link href={buildHref(Math.max(1, page - 1))}>
        <Button variant="ghost" size="sm" disabled={page === 1}>
          Previous
        </Button>
      </Link>
      <Link href={buildHref(Math.min(totalPages, page + 1))}>
        <Button variant="ghost" size="sm" disabled={page === totalPages}>
          Next
        </Button>
      </Link>
    </>
  );
}
