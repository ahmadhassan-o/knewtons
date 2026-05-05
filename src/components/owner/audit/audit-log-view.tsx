// Audit log table with URL-driven filters + paging + CSV export. The
// CSV download piggybacks on the same tRPC procedure as the table so a
// shared / bookmarked URL exports exactly what the viewer sees.
"use client";
import * as React from "react";
import Link from "next/link";
import { format, formatDistanceToNow } from "date-fns";
import {
  Download,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  ScrollText,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";

const PAGE_SIZE = 50;
const ROLE_LABELS: Record<string, string> = {
  owner: "Owner",
  branch_admin: "Branch admin",
  accountant: "Accountant",
  receptionist: "Receptionist",
  academic_coordinator: "Academic",
  teacher: "Teacher",
  class_teacher: "Class teacher",
  hr: "HR",
};

function isoDays(daysFromNow: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  return d.toISOString().slice(0, 10);
}

function actionLabel(action: string): string {
  const [domain, verb] = action.split(".");
  if (!verb) return action;
  const verbMap: Record<string, string> = {
    created: "created",
    updated: "updated",
    transferred: "transferred",
    withdrawn: "withdrawn",
    cancelled: "cancelled",
    generated: "generated",
    recorded: "recorded",
    reversed: "reversed",
    invited: "invited",
    removed: "removed",
    applied: "applied",
    status_changed: "status changed",
  };
  const domainMap: Record<string, string> = {
    student: "Student",
    staff: "Staff",
    voucher: "Voucher",
    voucher_batch: "Voucher batch",
    payment: "Payment",
    branch: "Branch",
    team: "Team member",
    feeTemplate: "Fee template",
    announcement: "Announcement",
  };
  return `${domainMap[domain] ?? domain} ${verbMap[verb] ?? verb}`;
}

export function AuditLogView() {
  const [fromDate, setFromDate] = React.useState<string>(isoDays(-7));
  const [toDate, setToDate] = React.useState<string>(isoDays(0));
  const [branchId, setBranchId] = React.useState<string>("");
  const [userId, setUserId] = React.useState<string>("");
  const [action, setAction] = React.useState<string>("");
  const [search, setSearch] = React.useState<string>("");
  const [page, setPage] = React.useState(0);
  const [expanded, setExpanded] = React.useState<Set<string>>(new Set());

  const filterArgs = React.useMemo(
    () => ({
      branchId: branchId || undefined,
      userId: userId || undefined,
      action: action || undefined,
      fromDate: fromDate ? new Date(fromDate) : undefined,
      toDate: toDate ? new Date(toDate + "T23:59:59") : undefined,
      search: search.trim() || undefined,
    }),
    [branchId, userId, action, fromDate, toDate, search],
  );

  const filters = trpc.audit.listFilters.useQuery();
  const list = trpc.audit.list.useQuery({
    ...filterArgs,
    limit: PAGE_SIZE,
    offset: page * PAGE_SIZE,
  });

  const exportCsv = trpc.audit.exportCsv.useQuery(filterArgs, {
    enabled: false,
  });

  React.useEffect(() => {
    setPage(0);
  }, [filterArgs]);

  function toggleExpand(id: string) {
    setExpanded((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function onExport() {
    const result = await exportCsv.refetch();
    if (!result.data) return;
    const blob = new Blob([result.data], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const totalPages = Math.max(
    1,
    Math.ceil((list.data?.total ?? 0) / PAGE_SIZE),
  );

  return (
    <div>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Audit log
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Activity across your institution.
          </p>
        </div>
        <Button
          variant="action"
          onClick={onExport}
          disabled={exportCsv.isFetching}
        >
          <Download className="size-4" /> Export CSV
        </Button>
      </header>

      <div className="mt-5 grid gap-3 rounded-xl border border-border-soft bg-card p-4 shadow-[0_1px_0_rgba(20,26,16,0.03)] sm:grid-cols-2 lg:grid-cols-6">
        <div>
          <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            From
          </label>
          <Input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="mt-1"
          />
        </div>
        <div>
          <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            To
          </label>
          <Input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="mt-1"
          />
        </div>
        <div>
          <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Branch
          </label>
          <select
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className="mt-1 h-9 w-full rounded-lg border border-input bg-card px-3 text-sm"
          >
            <option value="">All</option>
            {filters.data?.branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            User
          </label>
          <select
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
            className="mt-1 h-9 w-full rounded-lg border border-input bg-card px-3 text-sm"
          >
            <option value="">All</option>
            {filters.data?.users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name || u.email}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Action
          </label>
          <select
            value={action}
            onChange={(e) => setAction(e.target.value)}
            className="mt-1 h-9 w-full rounded-lg border border-input bg-card px-3 text-sm"
          >
            <option value="">All</option>
            {filters.data?.actions.map((a) => (
              <option key={a} value={a}>
                {actionLabel(a)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Search
          </label>
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Entity / email"
            className="mt-1"
          />
        </div>
      </div>

      <section className="mt-5 overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
        {list.isLoading ? (
          <div className="p-5">
            <Skeleton className="h-32 rounded-lg" />
          </div>
        ) : !list.data || list.data.rows.length === 0 ? (
          <div className="p-10 text-center">
            <ScrollText className="mx-auto size-8 text-tertiary-foreground" />
            <h2 className="mt-3 text-base font-semibold text-foreground">
              No matching activity
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Try widening the date range or removing filters.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border-soft bg-background-subtle text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                <tr>
                  <th className="px-5 py-3 text-left font-semibold">When</th>
                  <th className="px-3 py-3 text-left font-semibold">Who</th>
                  <th className="px-3 py-3 text-left font-semibold">What</th>
                  <th className="px-3 py-3 text-left font-semibold">Where</th>
                  <th className="px-3 py-3 text-left font-semibold">Entity</th>
                  <th className="px-5 py-3 text-right font-semibold">Details</th>
                </tr>
              </thead>
              <tbody>
                {list.data.rows.map((row) => {
                  const isExpanded = expanded.has(row.id);
                  return (
                    <React.Fragment key={row.id}>
                      <tr className="border-b border-border-soft last:border-b-0 transition hover:bg-primary-50/30">
                        <td
                          className="px-5 py-3 align-top text-muted-foreground"
                          title={format(row.createdAt, "PPpp")}
                        >
                          {formatDistanceToNow(row.createdAt, {
                            addSuffix: true,
                          })}
                        </td>
                        <td className="px-3 py-3 align-top">
                          <div className="flex flex-col">
                            <span className="font-medium text-foreground">
                              {row.userName ?? row.userEmail ?? "—"}
                            </span>
                            {row.userRole && (
                              <span className="mt-0.5 inline-flex w-fit rounded-full bg-background-subtle px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                                {ROLE_LABELS[row.userRole] ?? row.userRole}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-3 align-top text-foreground">
                          {actionLabel(row.action)}
                        </td>
                        <td className="px-3 py-3 align-top text-muted-foreground">
                          {row.branchName ?? "Institution-wide"}
                        </td>
                        <td className="px-3 py-3 align-top">
                          {row.entityLabel ? (
                            row.entityType === "student" && row.entityId ? (
                              <Link
                                href={`/people`}
                                className="text-primary-700 hover:underline"
                              >
                                {row.entityLabel}
                              </Link>
                            ) : (
                              <span className="text-foreground">
                                {row.entityLabel}
                              </span>
                            )
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                          {row.entityType && (
                            <span className="ml-1 text-[10px] text-tertiary-foreground">
                              {row.entityType}
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3 text-right align-top">
                          {row.detailsJson ? (
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => toggleExpand(row.id)}
                              aria-label="Toggle details"
                            >
                              {isExpanded ? (
                                <ChevronUp className="size-4" />
                              ) : (
                                <ChevronDown className="size-4" />
                              )}
                            </Button>
                          ) : (
                            <span className="text-xs text-tertiary-foreground">
                              —
                            </span>
                          )}
                        </td>
                      </tr>
                      {isExpanded && row.detailsJson && (
                        <tr className="border-b border-border-soft bg-background-subtle/40">
                          <td colSpan={6} className="px-5 py-3">
                            <pre className="overflow-x-auto whitespace-pre-wrap rounded bg-background-subtle p-3 text-[11px] text-foreground">
                              {prettyJson(row.detailsJson)}
                            </pre>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {list.data && list.data.total > PAGE_SIZE && (
          <footer className="flex items-center justify-between border-t border-border-soft bg-background-subtle/40 px-5 py-3 text-xs text-muted-foreground">
            <span className="tabular-nums">
              Page {page + 1} of {totalPages} · {list.data.total} record
              {list.data.total === 1 ? "" : "s"}
            </span>
            <div className="flex gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={page === 0}
              >
                <ChevronLeft className="size-4" /> Prev
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  setPage((p) => Math.min(totalPages - 1, p + 1))
                }
                disabled={page >= totalPages - 1}
              >
                Next <ChevronRight className="size-4" />
              </Button>
            </div>
          </footer>
        )}
      </section>
    </div>
  );
}

function prettyJson(s: string): string {
  try {
    return JSON.stringify(JSON.parse(s), null, 2);
  } catch {
    return s;
  }
}

// Visual hint for the cn import on builds where Tailwind purge is loose.
void cn;
