// Defaulters tab — list of students with overdue vouchers, broken into
// aging buckets. The Send Reminders button is a placeholder link to the
// communications module for now.
"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { AlertTriangle, MessageSquare, ChevronRight } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { formatPKR } from "@/lib/format";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";

type Bucket = "all" | "current" | "sixty" | "ninety" | "older";

const BUCKETS: {
  id: Bucket;
  label: string;
  range: string;
  daysFilter?: number;
}[] = [
  { id: "all", label: "All overdue", range: "All ages" },
  { id: "current", label: "1–30 days", range: "Current", daysFilter: undefined },
  { id: "sixty", label: "31–60 days", range: "30+", daysFilter: 31 },
  { id: "ninety", label: "61–90 days", range: "60+", daysFilter: 61 },
  { id: "older", label: "90+ days", range: "Long overdue", daysFilter: 91 },
];

export function DefaultersTab({
  branchId,
  canManage: _canManage,
}: {
  branchId: string;
  canManage: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const params = useSearchParams();

  const bucket = (params.get("bucket") ?? "all") as Bucket;
  const classId = params.get("class") ?? "";

  function setParam(key: string, value: string | null) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  }

  const classesQuery = trpc.class.listForBranch.useQuery({ branchId });
  const allClasses = classesQuery.data ?? [];

  const defaultersQuery = trpc.feeReports.defaulters.useQuery({
    branchId,
    classId: classId || undefined,
  });

  const allRows = defaultersQuery.data?.rows ?? [];
  const buckets = defaultersQuery.data?.buckets ?? {
    current: { count: 0, total: 0 },
    sixty: { count: 0, total: 0 },
    ninety: { count: 0, total: 0 },
    older: { count: 0, total: 0 },
  };
  const totalOutstanding =
    buckets.current.total +
    buckets.sixty.total +
    buckets.ninety.total +
    buckets.older.total;

  const filteredRows = React.useMemo(() => {
    if (bucket === "all") return allRows;
    if (bucket === "current") return allRows.filter((r) => r.oldestDays <= 30);
    if (bucket === "sixty")
      return allRows.filter((r) => r.oldestDays > 30 && r.oldestDays <= 60);
    if (bucket === "ninety")
      return allRows.filter((r) => r.oldestDays > 60 && r.oldestDays <= 90);
    return allRows.filter((r) => r.oldestDays > 90);
  }, [allRows, bucket]);

  return (
    <>
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            Defaulters
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {defaultersQuery.isLoading
              ? "Loading…"
              : `${allRows.length} student${
                  allRows.length === 1 ? "" : "s"
                } with overdue vouchers · ${formatPKR(totalOutstanding)} outstanding`}
          </p>
        </div>
        <Button asChild variant="action">
          <Link href={`/b/${branchId}/communications`}>
            <MessageSquare className="size-4" /> Send reminders
          </Link>
        </Button>
      </header>

      <section className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <BucketCard
          label="Current (1–30)"
          count={buckets.current.count}
          total={buckets.current.total}
          totalOutstanding={totalOutstanding}
          tone="warning"
          active={bucket === "current"}
          onClick={() =>
            setParam("bucket", bucket === "current" ? null : "current")
          }
        />
        <BucketCard
          label="31–60 days"
          count={buckets.sixty.count}
          total={buckets.sixty.total}
          totalOutstanding={totalOutstanding}
          tone="warning-strong"
          active={bucket === "sixty"}
          onClick={() => setParam("bucket", bucket === "sixty" ? null : "sixty")}
        />
        <BucketCard
          label="61–90 days"
          count={buckets.ninety.count}
          total={buckets.ninety.total}
          totalOutstanding={totalOutstanding}
          tone="danger"
          active={bucket === "ninety"}
          onClick={() =>
            setParam("bucket", bucket === "ninety" ? null : "ninety")
          }
        />
        <BucketCard
          label="90+ days"
          count={buckets.older.count}
          total={buckets.older.total}
          totalOutstanding={totalOutstanding}
          tone="danger-strong"
          active={bucket === "older"}
          onClick={() => setParam("bucket", bucket === "older" ? null : "older")}
        />
      </section>

      <section className="mt-5 grid gap-2 rounded-xl border border-border-soft bg-card p-3 sm:grid-cols-[minmax(140px,180px)_minmax(140px,180px)_auto]">
        <select
          value={bucket}
          onChange={(e) => setParam("bucket", e.target.value === "all" ? null : e.target.value)}
          className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
        >
          {BUCKETS.map((b) => (
            <option key={b.id} value={b.id}>
              {b.label}
            </option>
          ))}
        </select>
        <select
          value={classId}
          onChange={(e) => setParam("class", e.target.value || null)}
          className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
        >
          <option value="">All classes</option>
          {allClasses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </section>

      <div className="mt-5">
        {defaultersQuery.isLoading ? (
          <Skeleton className="h-40 rounded-xl" />
        ) : filteredRows.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border-soft bg-card px-6 py-14 text-center">
            <div className="mx-auto grid size-12 place-items-center rounded-full bg-primary-100 text-primary-700">
              <AlertTriangle className="size-5" />
            </div>
            <h3 className="mt-3 text-base font-semibold text-foreground">
              No defaulters in this view
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Either no overdue vouchers, or none match these filters.
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>Class · Section</TableHead>
                  <TableHead className="text-right"># vouchers</TableHead>
                  <TableHead className="text-right">Oldest (days)</TableHead>
                  <TableHead className="text-right">Outstanding</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead className="w-9" aria-label="Actions" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRows.map((r) => (
                  <TableRow
                    key={r.studentId}
                    className="transition-colors hover:bg-primary-50/40"
                  >
                    <TableCell>
                      <div className="flex flex-col">
                        <Link
                          href={`/b/${branchId}/people/students/${r.studentId}`}
                          className="font-medium text-foreground hover:text-primary-700 hover:underline"
                        >
                          {r.firstName} {r.lastName}
                        </Link>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {r.grNumber}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {r.className && r.sectionName
                        ? `${r.className} · ${r.sectionName}`
                        : "—"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {r.voucherCount}
                    </TableCell>
                    <TableCell
                      className={cn(
                        "text-right font-medium tabular-nums",
                        r.oldestDays > 60 && "text-danger-fg",
                      )}
                    >
                      {r.oldestDays}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {formatPKR(r.totalOutstanding)}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {r.phone ?? "—"}
                    </TableCell>
                    <TableCell>
                      <Link
                        href={`/b/${branchId}/fees?tab=vouchers&q=${encodeURIComponent(
                          r.grNumber,
                        )}`}
                        className="inline-flex items-center text-xs text-primary-700 hover:underline"
                      >
                        View
                        <ChevronRight className="size-3" />
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </>
  );
}

function BucketCard({
  label,
  count,
  total,
  totalOutstanding,
  tone,
  active,
  onClick,
}: {
  label: string;
  count: number;
  total: number;
  totalOutstanding: number;
  tone: "warning" | "warning-strong" | "danger" | "danger-strong";
  active: boolean;
  onClick: () => void;
}) {
  const toneClass =
    tone === "warning"
      ? "border-warning/30 bg-warning-bg/40"
      : tone === "warning-strong"
        ? "border-warning/40 bg-warning-bg/60"
        : tone === "danger"
          ? "border-danger/30 bg-danger-bg/40"
          : "border-danger/40 bg-danger-bg/60";
  const pct =
    totalOutstanding > 0 ? Math.round((total / totalOutstanding) * 100) : 0;
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-xl border px-4 py-3 text-left transition",
        toneClass,
        active && "ring-2 ring-primary-600 ring-offset-2",
      )}
    >
      <div className="text-xs font-medium uppercase tracking-[0.1em] text-muted-foreground">
        {label}
      </div>
      <div className="mt-1.5 flex items-end justify-between gap-2">
        <span className="font-heading text-xl font-semibold text-foreground">
          {count}
        </span>
        <span className="text-[11px] text-muted-foreground">{pct}%</span>
      </div>
      <p className="mt-1 text-xs text-foreground">{formatPKR(total)}</p>
    </button>
  );
}
