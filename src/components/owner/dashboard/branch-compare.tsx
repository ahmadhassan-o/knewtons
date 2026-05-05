// Cross-branch comparison surface. Three sections: metrics table sorted
// by composite score, performance scorecards, and year-over-year line
// charts. Charts are pure CSS/SVG — no chart library — to keep the
// bundle lean.
"use client";
import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Trophy, AlertTriangle, ArrowRight, BarChart3 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { formatPKR } from "@/lib/format";
import { Skeleton } from "@/components/ui/skeleton";

type Period = "today" | "week" | "month" | "quarter";

const PERIOD_LABEL: Record<Period, string> = {
  today: "Today",
  week: "This week",
  month: "This month",
  quarter: "This quarter",
};

export function BranchCompare() {
  const [period, setPeriod] = React.useState<Period>("month");

  const comparison = trpc.owner.branchComparison.useQuery({ period });
  const trend = trpc.owner.yearOverYearTrend.useQuery(undefined);

  const rows = React.useMemo(() => {
    const base = comparison.data ?? [];
    return base
      .map((b) => ({ ...b, score: scoreFor(b) }))
      .sort((a, b) => b.score - a.score);
  }, [comparison.data]);

  const top = rows[0];
  const bottom = rows.length >= 2 ? rows[rows.length - 1] : null;

  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Branch comparison
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Compare performance across all your branches.
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <span className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Period
          </span>
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value as Period)}
            className="h-9 rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
          >
            {(Object.keys(PERIOD_LABEL) as Period[]).map((p) => (
              <option key={p} value={p}>
                {PERIOD_LABEL[p]}
              </option>
            ))}
          </select>
        </label>
      </header>

      {/* Section 1 — table */}
      <section className="overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
        <header className="flex items-center justify-between border-b border-border-soft bg-background-subtle px-5 py-3">
          <h2 className="text-sm font-semibold text-foreground">
            Metrics by branch
          </h2>
          <span className="text-xs text-muted-foreground">
            {PERIOD_LABEL[period]} · sorted by score
          </span>
        </header>
        {comparison.isLoading ? (
          <div className="p-5">
            <Skeleton className="h-32 rounded-lg" />
          </div>
        ) : rows.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">
            No active branches yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border-soft bg-background-subtle text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                <tr>
                  <th className="px-5 py-3 text-left font-semibold">Branch</th>
                  <th className="px-3 py-3 text-right font-semibold">Students</th>
                  <th className="px-3 py-3 text-right font-semibold">Staff</th>
                  <th className="px-3 py-3 text-right font-semibold">Today</th>
                  <th className="px-3 py-3 text-right font-semibold">
                    {PERIOD_LABEL[period]}
                  </th>
                  <th className="px-3 py-3 text-right font-semibold">Defaulters</th>
                  <th className="px-3 py-3 text-right font-semibold">Conv.</th>
                  <th className="px-3 py-3 text-right font-semibold">Score</th>
                  <th className="px-5 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((b) => {
                  const isTop = top && top.branchId === b.branchId;
                  const isBottom = bottom && bottom.branchId === b.branchId;
                  return (
                    <tr
                      key={b.branchId}
                      className={cn(
                        "border-b border-border-soft last:border-b-0 transition hover:bg-primary-50/30",
                        isTop && "border-l-4 border-l-success",
                        isBottom && !isTop && "border-l-4 border-l-warning",
                      )}
                    >
                      <td className="px-5 py-3 align-middle">
                        <div className="flex flex-col">
                          <span className="font-medium text-foreground">
                            {b.branchName}
                          </span>
                          {isTop && (
                            <span className="mt-0.5 inline-flex w-fit items-center gap-1 rounded-full bg-success-bg px-1.5 py-0.5 text-[10px] font-semibold text-success-fg">
                              <Trophy className="size-3" /> Best performer
                            </span>
                          )}
                          {isBottom && !isTop && (
                            <span className="mt-0.5 inline-flex w-fit items-center gap-1 rounded-full bg-warning-bg px-1.5 py-0.5 text-[10px] font-semibold text-warning-fg">
                              <AlertTriangle className="size-3" /> Needs
                              attention
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-foreground">
                        {b.students}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-foreground">
                        {b.staff}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-muted-foreground">
                        {formatPKR(b.todayCollection, { withPrefix: false })}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-foreground">
                        {formatPKR(b.periodCollection, { withPrefix: false })}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-foreground">
                        {b.defaulters}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-muted-foreground">
                        {Math.round(b.conversionRate * 100)}%
                      </td>
                      <td className="px-3 py-3 text-right">
                        <span
                          className={cn(
                            "inline-flex min-w-[2.5rem] justify-center rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums",
                            scoreColorClass(b.score),
                          )}
                        >
                          {b.score}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <Link
                          href={`/branches/${b.branchId}/summary`}
                          className="inline-flex items-center gap-1 rounded-lg bg-primary-50 px-2.5 py-1 text-xs font-medium text-primary-700 transition hover:bg-primary-100"
                        >
                          View
                          <ArrowRight className="size-3" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Section 2 — scorecards */}
      <section>
        <header className="mb-3 flex items-end justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Performance scorecards
          </h2>
          <span className="text-xs text-muted-foreground">
            Based on {PERIOD_LABEL[period].toLowerCase()}
          </span>
        </header>
        {comparison.isLoading ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Skeleton className="h-44 rounded-xl" />
            <Skeleton className="h-44 rounded-xl" />
            <Skeleton className="h-44 rounded-xl" />
          </div>
        ) : rows.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border-soft bg-card p-6 text-center text-sm text-muted-foreground">
            No data yet.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map((b, i) => (
              <ScoreCard
                key={b.branchId}
                rank={i + 1}
                total={rows.length}
                row={b}
                period={period}
              />
            ))}
          </div>
        )}
      </section>

      {/* Section 3 — YoY trends */}
      <section className="overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
        <header className="flex items-center justify-between border-b border-border-soft bg-background-subtle px-5 py-3">
          <div className="flex items-center gap-2">
            <BarChart3 className="size-4 text-primary-700" />
            <h2 className="text-sm font-semibold text-foreground">
              12-month trends
            </h2>
          </div>
          <span className="text-xs text-muted-foreground">All branches</span>
        </header>
        {trend.isLoading ? (
          <div className="p-5">
            <Skeleton className="h-44 rounded-lg" />
          </div>
        ) : !trend.data || trend.data.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">
            No trend data yet.
          </p>
        ) : (
          <div className="grid gap-6 p-5 lg:grid-cols-3">
            <TrendChart
              title="Student admissions"
              data={trend.data.map((d) => ({ x: d.month, y: d.admissions }))}
              accent="text-info-fg"
              stroke="#3D6A8A"
            />
            <TrendChart
              title="Fee collection"
              data={trend.data.map((d) => ({ x: d.month, y: d.collection }))}
              accent="text-success-fg"
              stroke="#3D4A35"
              format={(n) => formatPKR(n, { withPrefix: false })}
            />
            <TrendChart
              title="Defaulters"
              data={trend.data.map((d) => ({ x: d.month, y: d.defaulters }))}
              accent="text-warning-fg"
              stroke="#A56A1F"
            />
          </div>
        )}
      </section>
    </div>
  );
}

type CompareRow = {
  branchId: string;
  branchName: string;
  students: number;
  staff: number;
  attendance: number | null;
  todayCollection: number;
  periodCollection: number;
  defaulters: number;
  conversionRate: number;
};

// Local composite score so the table can sort without a per-branch
// extra round-trip. Mirrors the weights used by branchPerformanceScore
// (collection 50% / defaulters 30% / growth 20%) but uses the metrics
// already on the row — close enough for ranking.
function scoreFor(b: CompareRow): number {
  const collectionScore = b.periodCollection > 0 ? 80 + Math.min(20, b.students / 10) : 0;
  const defScore =
    b.students > 0
      ? Math.max(0, 100 - Math.round((b.defaulters / b.students) * 100))
      : 100;
  const conv = Math.round(b.conversionRate * 100);
  return Math.round(collectionScore * 0.5 + defScore * 0.3 + conv * 0.2);
}

function scoreColorClass(score: number): string {
  if (score >= 80) return "bg-success-bg text-success-fg";
  if (score >= 60) return "bg-info-bg text-info-fg";
  if (score >= 40) return "bg-warning-bg text-warning-fg";
  return "bg-danger-bg text-danger-fg";
}

function ScoreCard({
  rank,
  total,
  row,
  period,
}: {
  rank: number;
  total: number;
  row: CompareRow & { score: number };
  period: Period;
}) {
  const performance = trpc.owner.branchPerformanceScore.useQuery({
    branchId: row.branchId,
    period,
  });
  const score = performance.data?.score ?? row.score;
  const breakdown = performance.data?.breakdown ?? {
    collection: 0,
    defaulters: 0,
    growth: 0,
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="rounded-xl border border-border-soft bg-card p-4"
    >
      <div className="flex items-start justify-between">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-foreground">
            {row.branchName}
          </h3>
          <p className="mt-0.5 text-[11px] uppercase tracking-[0.12em] text-tertiary-foreground">
            #{rank} of {total}
          </p>
        </div>
        <div
          className={cn(
            "rounded-lg px-3 py-1.5 text-xl font-bold tabular-nums",
            scoreColorClass(score),
          )}
        >
          {score}
        </div>
      </div>

      <div className="mt-4 space-y-2">
        <Mini bar="Collection" value={breakdown.collection} />
        <Mini bar="Defaulters" value={breakdown.defaulters} />
        <Mini bar="Growth" value={breakdown.growth} />
      </div>

      <p className="mt-3 text-[11px] text-muted-foreground">
        Based on {PERIOD_LABEL[period].toLowerCase()}
      </p>
    </motion.div>
  );
}

function Mini({ bar, value }: { bar: string; value: number }) {
  return (
    <div>
      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
        <span>{bar}</span>
        <span className="tabular-nums text-foreground">{value}</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-background-subtle">
        <div
          className={cn(
            "h-full rounded-full transition-[width]",
            value >= 80
              ? "bg-success"
              : value >= 60
                ? "bg-info"
                : value >= 40
                  ? "bg-warning"
                  : "bg-danger",
          )}
          style={{ width: `${Math.max(2, value)}%` }}
        />
      </div>
    </div>
  );
}

function TrendChart({
  title,
  data,
  accent,
  stroke,
  format,
}: {
  title: string;
  data: { x: string; y: number }[];
  accent: string;
  stroke: string;
  format?: (n: number) => string;
}) {
  if (data.length === 0) return null;
  const max = Math.max(1, ...data.map((d) => d.y));
  const W = 280;
  const H = 100;
  const stepX = data.length > 1 ? W / (data.length - 1) : 0;
  const points = data
    .map((d, i) => `${i * stepX},${H - (d.y / max) * H}`)
    .join(" ");
  const last = data[data.length - 1];
  return (
    <div>
      <header className="mb-2 flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          {title}
        </h3>
        <span className={cn("text-xs font-semibold tabular-nums", accent)}>
          {format ? format(last.y) : last.y.toLocaleString()}
        </span>
      </header>
      <div className="overflow-hidden rounded-lg border border-border-soft bg-background-subtle p-2">
        <svg
          width="100%"
          height={H + 16}
          viewBox={`0 -8 ${W} ${H + 16}`}
          preserveAspectRatio="none"
        >
          <polyline
            points={points}
            fill="none"
            stroke={stroke}
            strokeWidth={1.5}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {data.map((d, i) => (
            <circle
              key={d.x}
              cx={i * stepX}
              cy={H - (d.y / max) * H}
              r={1.6}
              fill={stroke}
            />
          ))}
        </svg>
      </div>
      <div className="mt-1 flex items-center justify-between text-[10px] text-tertiary-foreground">
        <span>{data[0]?.x}</span>
        <span>{last.x}</span>
      </div>
    </div>
  );
}
