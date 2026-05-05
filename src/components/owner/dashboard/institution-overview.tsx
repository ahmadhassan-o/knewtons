// Cross-branch aggregate widgets on the owner dashboard. Four stat
// cards, a 30-day collection trend, and a per-branch performance table.
// All data comes from owner.* tRPC procedures (owner role only).
"use client";
import * as React from "react";
import Link from "next/link";
import { format } from "date-fns";
import {
  GraduationCap,
  Briefcase,
  DollarSign,
  AlertCircle,
  ArrowRight,
  TrendingUp,
  Building2,
} from "lucide-react";
import { motion } from "framer-motion";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { formatPKR } from "@/lib/format";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export function InstitutionOverview() {
  const statsQuery = trpc.owner.institutionStats.useQuery();
  const trendQuery = trpc.owner.collectionTrend.useQuery({ days: 30 });
  const perBranchQuery = trpc.owner.perBranchStats.useQuery();

  const stats = statsQuery.data;

  return (
    <section className="grid gap-4">
      <header>
        <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          Institution overview
        </h2>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {statsQuery.isLoading || !stats ? (
          <>
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-24 rounded-xl" />
            ))}
          </>
        ) : (
          <>
            <StatCard
              icon={<GraduationCap className="size-4" />}
              label="Students"
              value={String(stats.totalStudents)}
              subtitle={`across ${stats.activeBranches} ${
                stats.activeBranches === 1 ? "branch" : "branches"
              }`}
            />
            <StatCard
              icon={<Briefcase className="size-4" />}
              label="Staff"
              value={String(stats.totalStaff)}
              subtitle={
                <PerBranchStaffSubtitle
                  branches={perBranchQuery.data ?? null}
                  fallback={`${stats.totalStaff} active`}
                />
              }
            />
            <StatCard
              icon={<DollarSign className="size-4" />}
              label="This month's collection"
              value={formatPKR(stats.thisMonthCollection)}
              subtitle={`${formatPKR(stats.thisMonthPending)} pending`}
            />
            <StatCard
              icon={<AlertCircle className="size-4" />}
              label="Defaulters"
              value={String(stats.totalDefaulters)}
              subtitle="students with overdue fees"
              tone={stats.totalDefaulters > 0 ? "warning" : "neutral"}
            />
          </>
        )}
      </div>

      <CollectionTrendCard
        loading={trendQuery.isLoading}
        data={trendQuery.data}
      />

      <BranchPerformanceTable
        loading={perBranchQuery.isLoading}
        data={perBranchQuery.data}
      />
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Stat cards                                                                 */
/* -------------------------------------------------------------------------- */

function StatCard({
  icon,
  label,
  value,
  subtitle,
  tone = "neutral",
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  subtitle: React.ReactNode;
  tone?: "neutral" | "warning";
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      className={cn(
        "rounded-xl border border-border-soft bg-card px-4 py-3 shadow-[0_1px_0_rgba(20,26,16,0.03)]",
        tone === "warning" && "border-warning/30 bg-warning-bg/30",
      )}
    >
      <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.1em] text-muted-foreground">
        <span
          className={cn(
            "text-primary-700",
            tone === "warning" && "text-warning-fg",
          )}
        >
          {icon}
        </span>
        {label}
      </div>
      <p
        className={cn(
          "mt-1.5 font-heading text-2xl font-semibold",
          tone === "warning" ? "text-warning-fg" : "text-foreground",
        )}
      >
        {value}
      </p>
      <p className="text-xs text-muted-foreground">{subtitle}</p>
    </motion.div>
  );
}

function PerBranchStaffSubtitle({
  branches,
  fallback,
}: {
  branches: PerBranchRow[] | null;
  fallback: string;
}) {
  if (!branches) return <>{fallback}</>;
  let teaching = 0;
  let nonTeaching = 0;
  for (const b of branches) {
    teaching += b.teachingCount;
    nonTeaching += b.nonTeachingCount;
  }
  return (
    <>
      {teaching} teaching, {nonTeaching} non-teaching
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Collection trend                                                           */
/* -------------------------------------------------------------------------- */

type TrendPoint = { date: string; amount: number };

function CollectionTrendCard({
  loading,
  data,
}: {
  loading: boolean;
  data: TrendPoint[] | undefined;
}) {
  return (
    <section className="rounded-2xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
      <header className="flex items-center gap-2 border-b border-border-soft px-5 py-3">
        <TrendingUp className="size-4 text-primary-700" />
        <h3 className="text-sm font-semibold text-foreground">
          Collection trend (30 days)
        </h3>
      </header>
      <div className="px-5 py-4">
        {loading ? (
          <Skeleton className="h-32 rounded-lg" />
        ) : !data || data.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border-soft bg-background-subtle/30 px-4 py-8 text-center text-sm text-muted-foreground">
            No payments recorded yet. Branch admins will populate this once
            vouchers are paid.
          </p>
        ) : (
          <Trend data={data} />
        )}
      </div>
    </section>
  );
}

function Trend({ data }: { data: TrendPoint[] }) {
  const max = Math.max(1, ...data.map((d) => d.amount));
  const total = data.reduce((s, d) => s + d.amount, 0);
  if (total === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border-soft bg-background-subtle/30 px-4 py-8 text-center text-sm text-muted-foreground">
        No payments in the last 30 days yet.
      </p>
    );
  }
  return (
    <div>
      <div className="flex items-end justify-between gap-1 h-32 px-1">
        {data.map((d) => {
          const pct = (d.amount / max) * 100;
          return (
            <div
              key={d.date}
              className="flex h-full flex-1 flex-col justify-end"
              title={`${format(new Date(d.date), "PP")} · ${formatPKR(d.amount)}`}
            >
              <div
                className={cn(
                  "rounded-t bg-primary-600/80 transition hover:bg-primary-700",
                  d.amount === 0 && "bg-background-subtle hover:bg-background-subtle",
                )}
                style={{ height: `${Math.max(d.amount === 0 ? 2 : 6, pct)}%` }}
              />
            </div>
          );
        })}
      </div>
      {/* X-axis labels every 5th day */}
      <div className="mt-2 flex justify-between px-1 text-[10px] text-muted-foreground">
        {data.map((d, i) => (
          <span key={d.date} className={cn("flex-1 text-center", i % 5 !== 0 && "invisible")}>
            {format(new Date(d.date), "d MMM")}
          </span>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Total over period:{" "}
        <span className="font-semibold text-foreground">{formatPKR(total)}</span>
      </p>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Per-branch table                                                           */
/* -------------------------------------------------------------------------- */

type PerBranchRow = {
  branchId: string;
  branchName: string;
  isActive: boolean;
  studentsCount: number;
  staffCount: number;
  teachingCount: number;
  nonTeachingCount: number;
  thisMonthCollection: number;
  thisMonthPending: number;
  defaultersCount: number;
};

function BranchPerformanceTable({
  loading,
  data,
}: {
  loading: boolean;
  data: PerBranchRow[] | undefined;
}) {
  return (
    <section className="rounded-2xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
      <header className="flex items-center gap-2 border-b border-border-soft px-5 py-3">
        <Building2 className="size-4 text-primary-700" />
        <h3 className="text-sm font-semibold text-foreground">
          Branch performance
        </h3>
      </header>
      {loading ? (
        <div className="px-5 py-4">
          <Skeleton className="h-32 rounded-lg" />
        </div>
      ) : !data || data.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-muted-foreground">
          No branches yet.
        </p>
      ) : (
        <>
          {/* Desktop */}
          <div className="hidden md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Branch</TableHead>
                  <TableHead className="text-right">Students</TableHead>
                  <TableHead className="text-right">Staff</TableHead>
                  <TableHead className="text-right">Collected</TableHead>
                  <TableHead className="text-right">Pending</TableHead>
                  <TableHead className="text-right">Defaulters</TableHead>
                  <TableHead className="w-32" aria-label="Actions" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((b) => (
                  <TableRow
                    key={b.branchId}
                    className={cn(
                      "transition-colors hover:bg-primary-50/30",
                      b.defaultersCount > 5 && "bg-warning-bg/30",
                    )}
                  >
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="font-medium text-foreground">
                          {b.branchName}
                        </span>
                        {!b.isActive && (
                          <span className="text-[11px] text-muted-foreground">
                            Inactive
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {b.studentsCount}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {b.staffCount}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatPKR(b.thisMonthCollection)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatPKR(b.thisMonthPending)}
                    </TableCell>
                    <TableCell
                      className={cn(
                        "text-right tabular-nums",
                        b.defaultersCount > 5 && "font-semibold text-warning-fg",
                      )}
                    >
                      {b.defaultersCount}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button asChild variant="ghost" size="sm">
                        <Link href={`/branches/${b.branchId}/summary`}>
                          View summary
                          <ArrowRight className="size-3.5" />
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Mobile cards */}
          <ul className="grid gap-2 px-3 py-3 md:hidden">
            {data.map((b) => (
              <li
                key={b.branchId}
                className={cn(
                  "rounded-xl border border-border-soft bg-card p-3",
                  b.defaultersCount > 5 && "border-warning/30 bg-warning-bg/30",
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-medium text-foreground">
                      {b.branchName}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {b.studentsCount} students · {b.staffCount} staff
                    </p>
                  </div>
                  <Button asChild variant="ghost" size="sm">
                    <Link href={`/branches/${b.branchId}/summary`}>
                      View
                    </Link>
                  </Button>
                </div>
                <dl className="mt-2 grid grid-cols-3 gap-2 border-t border-border-soft pt-2 text-xs">
                  <div>
                    <dt className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                      Collected
                    </dt>
                    <dd className="font-medium tabular-nums">
                      {formatPKR(b.thisMonthCollection)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                      Pending
                    </dt>
                    <dd className="font-medium tabular-nums">
                      {formatPKR(b.thisMonthPending)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                      Defaulters
                    </dt>
                    <dd
                      className={cn(
                        "font-medium tabular-nums",
                        b.defaultersCount > 5 && "text-warning-fg",
                      )}
                    >
                      {b.defaultersCount}
                    </dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
