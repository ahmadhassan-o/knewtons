// Reports tab — four sub-reports with date-range filter, simple HTML/CSS
// bar charts (no recharts dependency), CSV export, and print-friendly
// styling.
"use client";
import * as React from "react";
import Link from "next/link";
import { format } from "date-fns";
import {
  BarChart3,
  Calendar,
  Download,
  Printer,
  ChevronRight,
} from "lucide-react";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@/server/routers/_app";
import { trpc } from "@/lib/trpc";

type RouterOutputs = inferRouterOutputs<AppRouter>;
type CollectionSummaryData = RouterOutputs["feeReports"]["collectionSummary"];
type OutstandingFeesData = RouterOutputs["feeReports"]["outstandingFees"];
type DefaultersData = RouterOutputs["feeReports"]["defaulters"];
type PaymentsByMethodData = RouterOutputs["feeReports"]["paymentsByMethod"];
import { cn } from "@/lib/utils";
import { formatPKR } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const METHOD_LABELS: Record<string, string> = {
  cash: "Cash",
  cheque: "Cheque",
  bank_transfer: "Bank transfer",
  online_kuickpay: "Online (KuickPay)",
  card: "Card",
  other: "Other",
};

function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}
function endOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0);
}

function downloadCsv(filename: string, rows: (string | number)[][]) {
  const escape = (v: string | number) => {
    const s = String(v);
    if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const text = rows.map((r) => r.map(escape).join(",")).join("\n");
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function ReportsTab({
  branchId,
  canViewReports,
}: {
  branchId: string;
  canViewReports: boolean;
}) {
  const today = React.useMemo(() => new Date(), []);
  const monthStart = React.useMemo(() => startOfMonth(today), [today]);
  const monthEnd = React.useMemo(() => endOfMonth(today), [today]);

  const [fromDate, setFromDate] = React.useState(
    monthStart.toISOString().slice(0, 10),
  );
  const [toDate, setToDate] = React.useState(monthEnd.toISOString().slice(0, 10));
  const [appliedFrom, setAppliedFrom] = React.useState(fromDate);
  const [appliedTo, setAppliedTo] = React.useState(toDate);

  const summaryQuery = trpc.feeReports.collectionSummary.useQuery(
    {
      branchId,
      fromDate: new Date(appliedFrom),
      toDate: new Date(appliedTo),
    },
    { enabled: canViewReports },
  );
  const outstandingQuery = trpc.feeReports.outstandingFees.useQuery(
    { branchId },
    { enabled: canViewReports },
  );
  const defaultersQuery = trpc.feeReports.defaulters.useQuery(
    { branchId },
    { enabled: canViewReports },
  );
  const methodQuery = trpc.feeReports.paymentsByMethod.useQuery(
    {
      branchId,
      fromDate: new Date(appliedFrom),
      toDate: new Date(appliedTo),
    },
    { enabled: canViewReports },
  );

  if (!canViewReports) {
    return (
      <div className="rounded-2xl border border-dashed border-border-soft bg-card px-6 py-14 text-center">
        <div className="mx-auto grid size-12 place-items-center rounded-full bg-primary-100 text-primary-700">
          <BarChart3 className="size-5" />
        </div>
        <h3 className="mt-3 text-base font-semibold text-foreground">
          Restricted access
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Reports are visible to roles with the view_reports permission.
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-6">
      {/* Filters */}
      <section className="sticky top-0 z-10 -mx-1 flex flex-wrap items-end gap-2 rounded-xl border border-border-soft bg-card p-3 shadow-[0_1px_0_rgba(20,26,16,0.03)] print:hidden">
        <div className="grid gap-1">
          <label className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
            From
          </label>
          <Input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="h-9"
          />
        </div>
        <div className="grid gap-1">
          <label className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
            To
          </label>
          <Input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="h-9"
          />
        </div>
        <Button
          variant="action"
          size="sm"
          onClick={() => {
            setAppliedFrom(fromDate);
            setAppliedTo(toDate);
          }}
        >
          <Calendar className="size-4" /> Apply
        </Button>
        <span className="text-xs text-muted-foreground">
          {format(new Date(appliedFrom), "PP")} →{" "}
          {format(new Date(appliedTo), "PP")}
        </span>
        <div className="ml-auto">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => window.print()}
          >
            <Printer className="size-4" /> Print
          </Button>
        </div>
      </section>

      {/* Section 1 — Collection summary */}
      <CollectionSummary
        loading={summaryQuery.isLoading}
        data={summaryQuery.data}
        from={appliedFrom}
        to={appliedTo}
      />

      {/* Section 2 — Outstanding fees */}
      <OutstandingFees
        loading={outstandingQuery.isLoading}
        data={outstandingQuery.data}
        branchId={branchId}
      />

      {/* Section 3 — Defaulter aging */}
      <AgingChart loading={defaultersQuery.isLoading} data={defaultersQuery.data} />

      {/* Section 4 — Payments by method */}
      <PaymentsByMethod
        loading={methodQuery.isLoading}
        data={methodQuery.data}
        from={appliedFrom}
        to={appliedTo}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Section 1 — Collection summary                                             */
/* -------------------------------------------------------------------------- */

function CollectionSummary({
  loading,
  data,
  from,
  to,
}: {
  loading: boolean;
  data: CollectionSummaryData | undefined;
  from: string;
  to: string;
}) {
  function exportCsv() {
    if (!data) return;
    const rows: (string | number)[][] = [
      ["Day", "Total"],
      ...data.daily.map((d) => [d.day, d.total]),
    ];
    rows.push([]);
    rows.push(["Category", "Total"]);
    for (const c of data.byCategory) {
      rows.push([c.categoryName, c.total]);
    }
    downloadCsv(`collection-${from}-to-${to}.csv`, rows);
  }

  if (loading || !data) {
    return (
      <ReportCard title="Collection summary">
        <Skeleton className="h-32 rounded-lg" />
      </ReportCard>
    );
  }

  const dailyMax =
    data.daily.length === 0
      ? 0
      : Math.max(...data.daily.map((d) => d.total), 1);
  const categoryMax =
    data.byCategory.length === 0
      ? 0
      : Math.max(...data.byCategory.map((c) => c.total), 1);

  return (
    <ReportCard
      title="Collection summary"
      actions={
        <Button variant="ghost" size="sm" onClick={exportCsv}>
          <Download className="size-4" /> Export CSV
        </Button>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Total collected (range)" value={formatPKR(data.totalCollected)} />
        <Stat label="This month" value={formatPKR(data.thisMonth)} />
        <Stat label="By cash" value={formatPKR(data.byCash)} />
        <Stat label="By online" value={formatPKR(data.byOnline)} />
      </div>

      <div className="mt-5">
        <h4 className="mb-2 text-sm font-semibold text-foreground">
          Daily collection
        </h4>
        {data.daily.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border-soft bg-background-subtle/30 px-4 py-6 text-center text-xs text-muted-foreground">
            No payments in this date range.
          </p>
        ) : (
          <div className="grid gap-1.5">
            {data.daily.map((d) => (
              <div
                key={d.day}
                className="grid grid-cols-[100px_1fr_auto] items-center gap-2 text-xs"
              >
                <span className="text-muted-foreground">
                  {format(new Date(d.day), "PP")}
                </span>
                <div className="h-2 overflow-hidden rounded-full bg-background-subtle">
                  <div
                    className="h-full bg-primary-600"
                    style={{
                      width: `${Math.max(2, (d.total / dailyMax) * 100)}%`,
                    }}
                  />
                </div>
                <span className="font-medium tabular-nums">
                  {formatPKR(d.total)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="mt-5">
        <h4 className="mb-2 text-sm font-semibold text-foreground">
          By category (vouchers in range)
        </h4>
        {data.byCategory.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border-soft bg-background-subtle/30 px-4 py-6 text-center text-xs text-muted-foreground">
            No category data.
          </p>
        ) : (
          <div className="grid gap-1.5">
            {data.byCategory.map((c) => (
              <div
                key={c.categoryId}
                className="grid grid-cols-[150px_1fr_auto] items-center gap-2 text-xs"
              >
                <span>{c.categoryName}</span>
                <div className="h-2 overflow-hidden rounded-full bg-background-subtle">
                  <div
                    className="h-full bg-accent"
                    style={{
                      width: `${Math.max(2, (c.total / categoryMax) * 100)}%`,
                    }}
                  />
                </div>
                <span className="font-medium tabular-nums">
                  {formatPKR(c.total)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </ReportCard>
  );
}

/* -------------------------------------------------------------------------- */
/* Section 2 — Outstanding fees                                               */
/* -------------------------------------------------------------------------- */

function OutstandingFees({
  loading,
  data,
  branchId,
}: {
  loading: boolean;
  data: OutstandingFeesData | undefined;
  branchId: string;
}) {
  const [drillClassId, setDrillClassId] = React.useState<string | null>(null);

  function exportCsv() {
    if (!data) return;
    const rows: (string | number)[][] = [
      ["Class", "Students with outstanding", "Total outstanding"],
      ...data.byClass.map((c) => [
        c.className ?? "—",
        c.studentCount,
        c.outstanding,
      ]),
    ];
    downloadCsv(`outstanding-by-class.csv`, rows);
  }

  if (loading || !data) {
    return (
      <ReportCard title="Outstanding fees">
        <Skeleton className="h-32 rounded-lg" />
      </ReportCard>
    );
  }

  const drillStudents = drillClassId
    ? data.byStudent.filter((s) => s.classId === drillClassId)
    : [];

  return (
    <ReportCard
      title="Outstanding fees"
      actions={
        <Button variant="ghost" size="sm" onClick={exportCsv}>
          <Download className="size-4" /> Export CSV
        </Button>
      }
    >
      {data.byClass.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border-soft bg-background-subtle/30 px-4 py-8 text-center text-sm text-muted-foreground">
          Nothing outstanding. 🎉
        </p>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border-soft">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Class</TableHead>
                <TableHead className="text-right">Students</TableHead>
                <TableHead className="text-right">Outstanding</TableHead>
                <TableHead className="w-9" aria-label="Drill" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.byClass.map((c) => {
                const isOpen = drillClassId === c.classId;
                return (
                  <React.Fragment key={c.classId}>
                    <TableRow
                      className={cn(
                        "cursor-pointer transition-colors hover:bg-primary-50/40",
                        isOpen && "bg-primary-50/30",
                      )}
                      onClick={() =>
                        setDrillClassId(isOpen ? null : c.classId)
                      }
                    >
                      <TableCell className="font-medium text-foreground">
                        {c.className}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {c.studentCount}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {formatPKR(c.outstanding)}
                      </TableCell>
                      <TableCell>
                        <ChevronRight
                          className={cn(
                            "size-4 text-tertiary-foreground transition-transform",
                            isOpen && "rotate-90",
                          )}
                        />
                      </TableCell>
                    </TableRow>
                    {isOpen && (
                      <TableRow>
                        <TableCell colSpan={4} className="bg-background-subtle/30 p-0">
                          <ul className="divide-y divide-border-soft">
                            {drillStudents.length === 0 && (
                              <li className="px-4 py-2 text-xs text-muted-foreground">
                                No students with outstanding amounts.
                              </li>
                            )}
                            {drillStudents.map((s) => (
                              <li
                                key={s.studentId}
                                className="grid grid-cols-[1fr_auto_auto] items-center gap-3 px-4 py-2 text-xs"
                              >
                                <Link
                                  href={`/b/${branchId}/students/${s.studentId}`}
                                  className="font-medium text-foreground hover:text-primary-700 hover:underline"
                                >
                                  {s.firstName} {s.lastName}
                                  <span className="ml-2 font-mono text-[10px] text-muted-foreground">
                                    {s.grNumber}
                                  </span>
                                </Link>
                                <span className="text-muted-foreground tabular-nums">
                                  {s.voucherCount} voucher
                                  {s.voucherCount === 1 ? "" : "s"}
                                </span>
                                <span className="font-medium tabular-nums">
                                  {formatPKR(s.outstanding)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </TableCell>
                      </TableRow>
                    )}
                  </React.Fragment>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </ReportCard>
  );
}

/* -------------------------------------------------------------------------- */
/* Section 3 — Defaulter aging                                                */
/* -------------------------------------------------------------------------- */

function AgingChart({
  loading,
  data,
}: {
  loading: boolean;
  data: DefaultersData | undefined;
}) {
  function exportCsv() {
    if (!data) return;
    const rows: (string | number)[][] = [
      ["Bucket", "Count", "Total outstanding"],
      ["Current (1-30)", data.buckets.current.count, data.buckets.current.total],
      ["31-60 days", data.buckets.sixty.count, data.buckets.sixty.total],
      ["61-90 days", data.buckets.ninety.count, data.buckets.ninety.total],
      ["90+ days", data.buckets.older.count, data.buckets.older.total],
    ];
    downloadCsv(`defaulter-aging.csv`, rows);
  }

  if (loading || !data) {
    return (
      <ReportCard title="Defaulter aging">
        <Skeleton className="h-24 rounded-lg" />
      </ReportCard>
    );
  }

  const total =
    data.buckets.current.total +
    data.buckets.sixty.total +
    data.buckets.ninety.total +
    data.buckets.older.total;

  const buckets = [
    {
      label: "1–30 days",
      total: data.buckets.current.total,
      count: data.buckets.current.count,
      tone: "bg-warning",
    },
    {
      label: "31–60 days",
      total: data.buckets.sixty.total,
      count: data.buckets.sixty.count,
      tone: "bg-warning-fg",
    },
    {
      label: "61–90 days",
      total: data.buckets.ninety.total,
      count: data.buckets.ninety.count,
      tone: "bg-danger",
    },
    {
      label: "90+ days",
      total: data.buckets.older.total,
      count: data.buckets.older.count,
      tone: "bg-danger-fg",
    },
  ];

  return (
    <ReportCard
      title="Defaulter aging"
      actions={
        <Button variant="ghost" size="sm" onClick={exportCsv}>
          <Download className="size-4" /> Export CSV
        </Button>
      }
    >
      {total === 0 ? (
        <p className="rounded-lg border border-dashed border-border-soft bg-background-subtle/30 px-4 py-8 text-center text-sm text-muted-foreground">
          No defaulters in any bucket.
        </p>
      ) : (
        <>
          {/* Stacked bar */}
          <div className="overflow-hidden rounded-full bg-background-subtle">
            <div className="flex h-3 w-full">
              {buckets.map((b) => {
                const pct = total > 0 ? (b.total / total) * 100 : 0;
                if (pct === 0) return null;
                return (
                  <div
                    key={b.label}
                    className={cn("h-full", b.tone)}
                    style={{ width: `${pct}%` }}
                    title={`${b.label}: ${formatPKR(b.total)}`}
                  />
                );
              })}
            </div>
          </div>

          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {buckets.map((b) => (
              <div
                key={b.label}
                className="rounded-lg border border-border-soft bg-card px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2">
                  <span className={cn("size-2.5 rounded-full", b.tone)} />
                  <span className="font-medium">{b.label}</span>
                </div>
                <p className="mt-1 text-muted-foreground">
                  {b.count} student{b.count === 1 ? "" : "s"} ·{" "}
                  <span className="font-medium text-foreground">
                    {formatPKR(b.total)}
                  </span>
                </p>
              </div>
            ))}
          </div>
        </>
      )}
    </ReportCard>
  );
}

/* -------------------------------------------------------------------------- */
/* Section 4 — Payments by method                                             */
/* -------------------------------------------------------------------------- */

function PaymentsByMethod({
  loading,
  data,
  from,
  to,
}: {
  loading: boolean;
  data: PaymentsByMethodData | undefined;
  from: string;
  to: string;
}) {
  function exportCsv() {
    if (!data) return;
    const rows: (string | number)[][] = [
      ["Method", "Count", "Total"],
      ...data.map((r) => [METHOD_LABELS[r.method] ?? r.method, r.count, r.total]),
    ];
    downloadCsv(`payments-by-method-${from}-to-${to}.csv`, rows);
  }

  if (loading || !data) {
    return (
      <ReportCard title="Payments by method">
        <Skeleton className="h-24 rounded-lg" />
      </ReportCard>
    );
  }

  const total = data.reduce((s, r) => s + r.total, 0);

  return (
    <ReportCard
      title="Payments by method"
      actions={
        <Button variant="ghost" size="sm" onClick={exportCsv}>
          <Download className="size-4" /> Export CSV
        </Button>
      }
    >
      {data.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border-soft bg-background-subtle/30 px-4 py-8 text-center text-sm text-muted-foreground">
          No payments in this date range.
        </p>
      ) : (
        <>
          {/* Single-row stacked bar acting as a pie-chart equivalent. */}
          <div className="overflow-hidden rounded-full bg-background-subtle">
            <div className="flex h-3 w-full">
              {data.map((r, i) => {
                const pct = total > 0 ? (r.total / total) * 100 : 0;
                if (pct === 0) return null;
                const tones = [
                  "bg-primary-600",
                  "bg-accent",
                  "bg-warning",
                  "bg-info",
                  "bg-danger",
                  "bg-success",
                ];
                return (
                  <div
                    key={r.method}
                    className={tones[i % tones.length]}
                    style={{ width: `${pct}%` }}
                    title={`${METHOD_LABELS[r.method] ?? r.method}: ${formatPKR(r.total)}`}
                  />
                );
              })}
            </div>
          </div>

          <div className="mt-4 overflow-hidden rounded-lg border border-border-soft">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Method</TableHead>
                  <TableHead className="text-right">Count</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">% of total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((r) => {
                  const pct = total > 0 ? (r.total / total) * 100 : 0;
                  return (
                    <TableRow key={r.method}>
                      <TableCell className="font-medium">
                        {METHOD_LABELS[r.method] ?? r.method}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {r.count}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatPKR(r.total)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-muted-foreground">
                        {pct.toFixed(1)}%
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </ReportCard>
  );
}

/* -------------------------------------------------------------------------- */
/* Atoms                                                                      */
/* -------------------------------------------------------------------------- */

function ReportCard({
  title,
  actions,
  children,
}: {
  title: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
      <header className="flex items-start justify-between gap-3 border-b border-border-soft px-5 py-3">
        <h3 className="text-base font-semibold text-foreground">{title}</h3>
        <div className="print:hidden">{actions}</div>
      </header>
      <div className="px-5 py-4">{children}</div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border-soft bg-card px-3 py-2">
      <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
        {label}
      </span>
      <p className="font-heading text-lg font-semibold text-foreground">
        {value}
      </p>
    </div>
  );
}
