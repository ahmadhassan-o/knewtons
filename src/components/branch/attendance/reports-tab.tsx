// Reports tab. Four subsections built off branchDailyTrend +
// branchSectionSummaries + sectionStudentSummaries + atRiskStudents.
// Filters live in local state; defaults give the teacher useful data
// without configuration (this month, no class filter).
"use client";
import * as React from "react";
import Link from "next/link";
import { format } from "date-fns";
import { motion } from "framer-motion";
import { Printer, AlertTriangle, Phone } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

function isoDays(daysFromNow: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  return d.toISOString().slice(0, 10);
}

export function ReportsTab({ branchId }: { branchId: string }) {
  const [fromDate, setFromDate] = React.useState(isoDays(-30));
  const [toDate, setToDate] = React.useState(isoDays(0));
  const [classId, setClassId] = React.useState<string>("");
  const [sectionId, setSectionId] = React.useState<string>("");

  const sectionsList = trpc.attendance.branchSectionsForReports.useQuery({
    branchId,
  });

  const fromArg = new Date(fromDate);
  const toArg = new Date(toDate);

  const dailyTrend = trpc.attendance.branchDailyTrend.useQuery({
    branchId,
    classId: classId || undefined,
    fromDate: fromArg,
    toDate: toArg,
  });

  const sectionSummaries = trpc.attendance.branchSectionSummaries.useQuery({
    branchId,
    classId: classId || undefined,
    fromDate: fromArg,
    toDate: toArg,
  });

  const studentSummaries = trpc.attendance.sectionStudentSummaries.useQuery(
    {
      sectionId,
      fromDate: fromArg,
      toDate: toArg,
    },
    { enabled: !!sectionId },
  );

  const atRisk = trpc.attendance.atRiskStudents.useQuery({
    branchId,
    threshold: 80,
    fromDate: fromArg,
    toDate: toArg,
  });

  const classOptions = React.useMemo(() => {
    if (!sectionsList.data) return [];
    const map = new Map<string, string>();
    for (const r of sectionsList.data) map.set(r.classId, r.className);
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [sectionsList.data]);

  const sectionOptions = React.useMemo(() => {
    if (!sectionsList.data) return [];
    return sectionsList.data
      .filter((s) => !classId || s.classId === classId)
      .map((s) => ({ id: s.sectionId, name: `${s.className} · ${s.sectionName}` }));
  }, [sectionsList.data, classId]);

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-border-soft bg-card p-4 shadow-[0_1px_0_rgba(20,26,16,0.03)]">
        <div className="grid gap-3 sm:grid-cols-4">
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
              Class
            </label>
            <select
              value={classId}
              onChange={(e) => {
                setClassId(e.target.value);
                setSectionId("");
              }}
              className="mt-1 h-9 w-full rounded-lg border border-input bg-card px-3 text-sm"
            >
              <option value="">All</option>
              {classOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Section
            </label>
            <select
              value={sectionId}
              onChange={(e) => setSectionId(e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-input bg-card px-3 text-sm"
            >
              <option value="">— pick for per-student —</option>
              {sectionOptions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <Link
          href={`/b/${branchId}/attendance/print?from=${fromDate}&to=${toDate}&sectionId=${sectionId}&classId=${classId}`}
          target="_blank"
          rel="noopener"
          className="inline-flex items-center gap-1 rounded-lg bg-primary-700 px-3 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary-800"
        >
          <Printer className="size-4" /> Print attendance register
        </Link>
      </div>

      {/* Section 1 — per-student */}
      <PerStudent
        sectionId={sectionId}
        data={studentSummaries.data}
        isLoading={studentSummaries.isLoading}
        branchId={branchId}
      />

      {/* Section 2 — per-section bar chart */}
      <SectionAverages
        data={sectionSummaries.data}
        isLoading={sectionSummaries.isLoading}
      />

      {/* Section 3 — daily trend */}
      <DailyTrend
        data={dailyTrend.data}
        isLoading={dailyTrend.isLoading}
      />

      {/* Section 4 — at-risk */}
      <AtRisk data={atRisk.data} isLoading={atRisk.isLoading} branchId={branchId} />
    </div>
  );
}

function PerStudent({
  sectionId,
  data,
  isLoading,
  branchId,
}: {
  sectionId: string;
  data:
    | {
        studentId: string;
        firstName: string;
        lastName: string;
        rollNumber: number | null;
        grNumber: string;
        totalDays: number;
        present: number;
        absent: number;
        late: number;
        halfDay: number;
        excused: number;
        notMarked: number;
        percentage: number;
      }[]
    | undefined;
  isLoading: boolean;
  branchId: string;
}) {
  if (!sectionId) {
    return (
      <section className="rounded-xl border border-dashed border-border-soft bg-card p-6">
        <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          Per-student attendance
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Pick a section above to see per-student attendance.
        </p>
      </section>
    );
  }

  return (
    <section className="overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
      <header className="border-b border-border-soft bg-background-subtle px-5 py-3">
        <h2 className="text-sm font-semibold text-foreground">
          Per-student attendance
        </h2>
      </header>
      {isLoading ? (
        <div className="p-5">
          <Skeleton className="h-32" />
        </div>
      ) : !data || data.length === 0 ? (
        <p className="p-10 text-center text-sm text-muted-foreground">
          No data for this section + period.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-border-soft bg-background-subtle text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
              <tr>
                <th className="px-5 py-3 text-left font-semibold">Roll</th>
                <th className="px-3 py-3 text-left font-semibold">Name</th>
                <th className="px-3 py-3 text-right font-semibold">Days</th>
                <th className="px-3 py-3 text-right font-semibold">P</th>
                <th className="px-3 py-3 text-right font-semibold">A</th>
                <th className="px-3 py-3 text-right font-semibold">L</th>
                <th className="px-3 py-3 text-right font-semibold">E</th>
                <th className="px-3 py-3 text-right font-semibold">%</th>
                <th className="px-5 py-3 text-left font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {[...data]
                .sort((a, b) => a.percentage - b.percentage)
                .map((r) => (
                  <tr
                    key={r.studentId}
                    className="border-b border-border-soft last:border-b-0 transition hover:bg-primary-50/30"
                  >
                    <td className="px-5 py-3 align-middle tabular-nums text-muted-foreground">
                      {r.rollNumber ?? "—"}
                    </td>
                    <td className="px-3 py-3 align-middle font-medium text-foreground">
                      <Link
                        href={`/b/${branchId}/students/${r.studentId}`}
                        className="hover:text-primary-700 hover:underline"
                      >
                        {r.firstName} {r.lastName}
                      </Link>
                    </td>
                    <td className="px-3 py-3 text-right align-middle tabular-nums text-foreground">
                      {r.totalDays - r.notMarked}
                    </td>
                    <td className="px-3 py-3 text-right align-middle tabular-nums text-success-fg">
                      {r.present}
                    </td>
                    <td className="px-3 py-3 text-right align-middle tabular-nums text-danger-fg">
                      {r.absent}
                    </td>
                    <td className="px-3 py-3 text-right align-middle tabular-nums text-warning-fg">
                      {r.late}
                    </td>
                    <td className="px-3 py-3 text-right align-middle tabular-nums text-info-fg">
                      {r.excused}
                    </td>
                    <td className="px-3 py-3 text-right align-middle tabular-nums font-semibold text-foreground">
                      {r.percentage}%
                    </td>
                    <td className="px-5 py-3 align-middle">
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ring-1 ring-inset",
                          statusTint(r.percentage),
                        )}
                      >
                        {statusLabel(r.percentage)}
                      </span>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function statusLabel(pct: number): string {
  if (pct >= 95) return "Excellent";
  if (pct >= 80) return "Good";
  if (pct >= 70) return "Concerning";
  return "Poor";
}
function statusTint(pct: number): string {
  if (pct >= 95) return "bg-success-bg text-success-fg ring-success/20";
  if (pct >= 80) return "bg-info-bg text-info-fg ring-info/20";
  if (pct >= 70) return "bg-warning-bg text-warning-fg ring-warning/20";
  return "bg-danger-bg text-danger-fg ring-danger/20";
}

function SectionAverages({
  data,
  isLoading,
}: {
  data:
    | {
        sectionId: string;
        sectionName: string;
        className: string;
        enrolled: number;
        percentage: number;
      }[]
    | undefined;
  isLoading: boolean;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
      <header className="border-b border-border-soft bg-background-subtle px-5 py-3">
        <h2 className="text-sm font-semibold text-foreground">
          Per-section average attendance
        </h2>
      </header>
      {isLoading ? (
        <div className="p-5">
          <Skeleton className="h-32" />
        </div>
      ) : !data || data.length === 0 ? (
        <p className="p-10 text-center text-sm text-muted-foreground">
          No section data yet.
        </p>
      ) : (
        <div className="grid gap-4 p-5">
          <div className="grid gap-2">
            {data.map((s, i) => (
              <motion.div
                key={s.sectionId}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.25, delay: i * 0.02 }}
                className="grid grid-cols-[140px_minmax(0,1fr)_60px] items-center gap-3"
              >
                <span className="truncate text-xs font-medium text-foreground">
                  {s.className} · {s.sectionName}
                </span>
                <div className="h-2.5 overflow-hidden rounded-full bg-background-subtle">
                  <div
                    className={cn(
                      "h-full rounded-full",
                      s.percentage >= 95
                        ? "bg-success"
                        : s.percentage >= 80
                          ? "bg-info"
                          : s.percentage >= 70
                            ? "bg-warning"
                            : "bg-danger",
                    )}
                    style={{ width: `${Math.max(2, s.percentage)}%` }}
                  />
                </div>
                <span className="text-right text-xs font-semibold tabular-nums text-foreground">
                  {s.percentage}%
                </span>
              </motion.div>
            ))}
          </div>
          <div className="overflow-x-auto border-t border-border-soft pt-4">
            <table className="w-full text-sm">
              <thead className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                <tr>
                  <th className="py-2 text-left font-semibold">Section</th>
                  <th className="py-2 text-right font-semibold">Enrolled</th>
                  <th className="py-2 text-right font-semibold">Avg %</th>
                </tr>
              </thead>
              <tbody>
                {data.map((s) => (
                  <tr key={s.sectionId} className="border-t border-border-soft">
                    <td className="py-2 text-foreground">
                      {s.className} · {s.sectionName}
                    </td>
                    <td className="py-2 text-right tabular-nums text-muted-foreground">
                      {s.enrolled}
                    </td>
                    <td className="py-2 text-right tabular-nums font-semibold text-foreground">
                      {s.percentage}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}

function DailyTrend({
  data,
  isLoading,
}: {
  data: { date: string; percentage: number }[] | undefined;
  isLoading: boolean;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
      <header className="border-b border-border-soft bg-background-subtle px-5 py-3">
        <h2 className="text-sm font-semibold text-foreground">Daily trend</h2>
      </header>
      {isLoading ? (
        <div className="p-5">
          <Skeleton className="h-32" />
        </div>
      ) : !data || data.length === 0 ? (
        <p className="p-10 text-center text-sm text-muted-foreground">
          No daily data for this range.
        </p>
      ) : (
        <div className="p-5">
          <DailyChart data={data} />
        </div>
      )}
    </section>
  );
}

function DailyChart({
  data,
}: {
  data: { date: string; percentage: number }[];
}) {
  const W = 720;
  const H = 140;
  const max = 100;
  const stepX = data.length > 1 ? W / (data.length - 1) : 0;
  const points = data
    .map((d, i) => `${i * stepX},${H - (d.percentage / max) * H}`)
    .join(" ");
  const last = data[data.length - 1];
  return (
    <div>
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>Daily attendance %</span>
        <span className="text-sm font-semibold text-foreground">
          {last.percentage}%
        </span>
      </div>
      <div className="mt-3 overflow-hidden rounded-lg border border-border-soft bg-background-subtle p-3">
        <svg
          width="100%"
          height={H + 16}
          viewBox={`0 -8 ${W} ${H + 16}`}
          preserveAspectRatio="none"
        >
          <line
            x1={0}
            y1={H * 0.2}
            x2={W}
            y2={H * 0.2}
            stroke="#cfd9dd"
            strokeDasharray="2,3"
            strokeWidth={1}
          />
          <polyline
            points={points}
            fill="none"
            stroke="#3D4A35"
            strokeWidth={1.5}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {data.map((d, i) => (
            <circle
              key={d.date}
              cx={i * stepX}
              cy={H - (d.percentage / max) * H}
              r={2}
              fill="#3D4A35"
            />
          ))}
        </svg>
      </div>
      <div className="mt-1 flex items-center justify-between text-[10px] text-tertiary-foreground">
        <span>{data[0]?.date}</span>
        <span>{last.date}</span>
      </div>
    </div>
  );
}

function AtRisk({
  data,
  isLoading,
  branchId,
}: {
  data:
    | {
        studentId: string;
        firstName: string;
        lastName: string;
        className: string | null;
        sectionName: string | null;
        percentage: number;
        lastAbsentDate: string | null;
        guardianPhone: string | null;
      }[]
    | undefined;
  isLoading: boolean;
  branchId: string;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
      <header className="flex items-center gap-2 border-b border-border-soft bg-warning-bg/40 px-5 py-3">
        <AlertTriangle className="size-4 text-warning-fg" />
        <h2 className="text-sm font-semibold text-foreground">
          At-risk students
        </h2>
        <span className="text-xs text-muted-foreground">
          (under 80%)
        </span>
      </header>
      {isLoading ? (
        <div className="p-5">
          <Skeleton className="h-24" />
        </div>
      ) : !data || data.length === 0 ? (
        <p className="p-6 text-center text-sm text-muted-foreground">
          No students under the threshold.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-border-soft bg-background-subtle text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
              <tr>
                <th className="px-5 py-3 text-left font-semibold">Name</th>
                <th className="px-3 py-3 text-left font-semibold">
                  Class · Section
                </th>
                <th className="px-3 py-3 text-right font-semibold">Att %</th>
                <th className="px-3 py-3 text-left font-semibold">
                  Last absent
                </th>
                <th className="px-5 py-3 text-right font-semibold">Notify</th>
              </tr>
            </thead>
            <tbody>
              {data.map((r) => (
                <tr
                  key={r.studentId}
                  className="border-b border-border-soft last:border-b-0 transition hover:bg-primary-50/30"
                >
                  <td className="px-5 py-3 align-middle">
                    <Link
                      href={`/b/${branchId}/students/${r.studentId}`}
                      className="font-medium text-foreground hover:text-primary-700 hover:underline"
                    >
                      {r.firstName} {r.lastName}
                    </Link>
                  </td>
                  <td className="px-3 py-3 align-middle text-muted-foreground">
                    {r.className && r.sectionName
                      ? `${r.className} · ${r.sectionName}`
                      : "—"}
                  </td>
                  <td className="px-3 py-3 text-right align-middle tabular-nums font-semibold text-warning-fg">
                    {r.percentage}%
                  </td>
                  <td className="px-3 py-3 align-middle text-muted-foreground">
                    {r.lastAbsentDate
                      ? format(new Date(r.lastAbsentDate), "MMM d, yyyy")
                      : "—"}
                  </td>
                  <td className="px-5 py-3 text-right align-middle">
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled
                      title="Coming with Phase E communications"
                    >
                      <Phone className="size-3" /> Notify
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
