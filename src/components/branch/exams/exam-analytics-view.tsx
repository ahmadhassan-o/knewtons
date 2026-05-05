// Analytics tab. Four sections: class summary, subject pass %, grade
// distribution, at-risk students. Charts are pure SVG/CSS — no chart
// library — to keep the bundle lean.
"use client";
import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  Phone,
  Trophy,
  Award,
  BookOpen,
  Users,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

const GRADE_COLORS: Record<string, string> = {
  "A+": "#3D4A35",
  A: "#5B6A4F",
  "B+": "#7A8B65",
  B: "#A8B47F",
  "C+": "#D6C490",
  C: "#E2B777",
  D: "#C77F50",
  F: "#A04B3A",
  "—": "#9B9D8C",
};

export function ExamAnalyticsView({
  branchId,
  examId,
  examSubjects,
  isPublished,
}: {
  branchId: string;
  examId: string;
  examSubjects: unknown[];
  isPublished: boolean;
}) {
  void branchId;
  void examSubjects;

  const classSummary = trpc.marks.classPerformanceSummary.useQuery(
    { examId },
    { enabled: isPublished },
  );
  const subjectPerf = trpc.marks.subjectPerformance.useQuery(
    { examId },
    { enabled: isPublished },
  );
  const gradeDist = trpc.marks.gradeDistribution.useQuery(
    { examId },
    { enabled: isPublished },
  );
  const atRisk = trpc.marks.atRiskExamStudents.useQuery(
    { examId },
    { enabled: isPublished },
  );

  if (!isPublished) {
    return (
      <p className="rounded-xl border border-dashed border-border-soft bg-card p-10 text-center text-sm text-muted-foreground">
        Analytics show up once the exam is published.
      </p>
    );
  }

  return (
    <div className="grid gap-6">
      {/* Section 1 — class summary */}
      <ClassSummary
        rows={classSummary.data ?? []}
        isLoading={classSummary.isLoading}
      />
      {/* Section 2 — subject performance */}
      <SubjectPerformance
        rows={subjectPerf.data ?? []}
        isLoading={subjectPerf.isLoading}
      />
      {/* Section 3 — grade distribution */}
      <GradeDistribution
        rows={gradeDist.data ?? []}
        isLoading={gradeDist.isLoading}
      />
      {/* Section 4 — at-risk */}
      <AtRiskStudents rows={atRisk.data ?? []} isLoading={atRisk.isLoading} />
    </div>
  );
}

function ClassSummary({
  rows,
  isLoading,
}: {
  rows: {
    classId: string;
    className: string;
    totalAppeared: number;
    passCount: number;
    failCount: number;
    compartmentCount: number;
    absentCount: number;
    averagePercentage: number;
    highestPercentage: number;
    lowestPercentage: number;
    medianPercentage: number;
    top3: { studentId: string; firstName: string; lastName: string; percentage: number }[];
    bottom3: { studentId: string; firstName: string; lastName: string; percentage: number }[];
  }[];
  isLoading: boolean;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
      <header className="flex items-center gap-2 border-b border-border-soft bg-background-subtle px-5 py-3">
        <Users className="size-4 text-primary-700" />
        <h2 className="text-sm font-semibold text-foreground">
          Class performance summary
        </h2>
      </header>
      {isLoading ? (
        <div className="p-5">
          <Skeleton className="h-32" />
        </div>
      ) : rows.length === 0 ? (
        <p className="p-10 text-center text-sm text-muted-foreground">
          No class data yet.
        </p>
      ) : (
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          {rows.map((c, i) => (
            <motion.div
              key={c.classId}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: i * 0.03 }}
              className="rounded-lg border border-border-soft bg-card p-4"
            >
              <header className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-foreground">
                  {c.className}
                </h3>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {c.totalAppeared} students
                </span>
              </header>
              <div className="mt-2 grid grid-cols-4 gap-1 text-[11px]">
                <Stat label="Pass" value={c.passCount} tint="text-success-fg" />
                <Stat label="Fail" value={c.failCount} tint="text-danger-fg" />
                <Stat
                  label="Comp"
                  value={c.compartmentCount}
                  tint="text-warning-fg"
                />
                <Stat
                  label="Absent"
                  value={c.absentCount}
                  tint="text-muted-foreground"
                />
              </div>
              <div className="mt-3 grid grid-cols-4 gap-1 text-[11px]">
                <Stat label="Avg" value={`${c.averagePercentage.toFixed(1)}%`} />
                <Stat label="Median" value={`${c.medianPercentage.toFixed(1)}%`} />
                <Stat label="High" value={`${c.highestPercentage.toFixed(1)}%`} />
                <Stat label="Low" value={`${c.lowestPercentage.toFixed(1)}%`} />
              </div>
              <div className="mt-3 grid gap-2 border-t border-border-soft pt-2 text-[11px] sm:grid-cols-2">
                <div>
                  <p className="font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    <Trophy className="mr-1 inline size-3 text-success-fg" />
                    Top 3
                  </p>
                  <ul className="mt-1 grid gap-0.5 text-foreground">
                    {c.top3.map((t) => (
                      <li
                        key={t.studentId}
                        className="flex justify-between gap-2"
                      >
                        <span className="truncate">
                          {t.firstName} {t.lastName}
                        </span>
                        <span className="tabular-nums">
                          {t.percentage.toFixed(1)}%
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    <Award className="mr-1 inline size-3 text-warning-fg" />
                    Bottom 3
                  </p>
                  <ul className="mt-1 grid gap-0.5 text-foreground">
                    {c.bottom3.map((t) => (
                      <li
                        key={t.studentId}
                        className="flex justify-between gap-2"
                      >
                        <span className="truncate">
                          {t.firstName} {t.lastName}
                        </span>
                        <span className="tabular-nums">
                          {t.percentage.toFixed(1)}%
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </section>
  );
}

function Stat({
  label,
  value,
  tint,
}: {
  label: string;
  value: string | number;
  tint?: string;
}) {
  return (
    <div className="rounded bg-background-subtle px-2 py-1">
      <p className="text-[9px] uppercase tracking-[0.1em] text-muted-foreground">
        {label}
      </p>
      <p className={cn("tabular-nums font-semibold", tint ?? "text-foreground")}>
        {value}
      </p>
    </div>
  );
}

function SubjectPerformance({
  rows,
  isLoading,
}: {
  rows: {
    subjectId: string;
    subjectName: string;
    subjectCode: string;
    totalStudents: number;
    presentCount: number;
    passCount: number;
    failCount: number;
    passPercentage: number;
    averageMarks: number;
  }[];
  isLoading: boolean;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
      <header className="flex items-center gap-2 border-b border-border-soft bg-background-subtle px-5 py-3">
        <BookOpen className="size-4 text-primary-700" />
        <h2 className="text-sm font-semibold text-foreground">
          Subject-wise pass %
        </h2>
      </header>
      {isLoading ? (
        <div className="p-5">
          <Skeleton className="h-32" />
        </div>
      ) : rows.length === 0 ? (
        <p className="p-10 text-center text-sm text-muted-foreground">
          No subject data yet.
        </p>
      ) : (
        <div className="grid gap-4 p-5">
          <div className="grid gap-2">
            {rows.map((s, i) => (
              <motion.div
                key={s.subjectId}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.25, delay: i * 0.02 }}
                className="grid grid-cols-[160px_minmax(0,1fr)_60px] items-center gap-3"
              >
                <span className="truncate text-xs font-medium text-foreground">
                  {s.subjectName}
                </span>
                <div className="h-2.5 overflow-hidden rounded-full bg-background-subtle">
                  <div
                    className={cn(
                      "h-full rounded-full",
                      s.passPercentage >= 80
                        ? "bg-success"
                        : s.passPercentage >= 60
                          ? "bg-info"
                          : s.passPercentage >= 40
                            ? "bg-warning"
                            : "bg-danger",
                    )}
                    style={{ width: `${Math.max(2, s.passPercentage)}%` }}
                  />
                </div>
                <span className="text-right text-xs font-semibold tabular-nums text-foreground">
                  {s.passPercentage.toFixed(1)}%
                </span>
              </motion.div>
            ))}
          </div>
          <div className="overflow-x-auto border-t border-border-soft pt-4">
            <table className="w-full text-sm">
              <thead className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                <tr>
                  <th className="py-2 text-left font-semibold">Subject</th>
                  <th className="py-2 text-right font-semibold">Students</th>
                  <th className="py-2 text-right font-semibold">Pass</th>
                  <th className="py-2 text-right font-semibold">Fail</th>
                  <th className="py-2 text-right font-semibold">Pass %</th>
                  <th className="py-2 text-right font-semibold">Avg marks</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.subjectId} className="border-t border-border-soft">
                    <td className="py-2 font-medium text-foreground">
                      {s.subjectName}{" "}
                      <span className="ml-1 font-mono text-[10px] text-tertiary-foreground">
                        {s.subjectCode}
                      </span>
                    </td>
                    <td className="py-2 text-right tabular-nums">
                      {s.presentCount}
                    </td>
                    <td className="py-2 text-right tabular-nums text-success-fg">
                      {s.passCount}
                    </td>
                    <td className="py-2 text-right tabular-nums text-danger-fg">
                      {s.failCount}
                    </td>
                    <td className="py-2 text-right tabular-nums font-semibold">
                      {s.passPercentage.toFixed(1)}%
                    </td>
                    <td className="py-2 text-right tabular-nums">
                      {s.averageMarks.toFixed(1)}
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

function GradeDistribution({
  rows,
  isLoading,
}: {
  rows: { grade: string; count: number; percentage: number }[];
  isLoading: boolean;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
      <header className="border-b border-border-soft bg-background-subtle px-5 py-3">
        <h2 className="text-sm font-semibold text-foreground">
          Grade distribution
        </h2>
      </header>
      {isLoading ? (
        <div className="p-5">
          <Skeleton className="h-24" />
        </div>
      ) : rows.length === 0 ? (
        <p className="p-10 text-center text-sm text-muted-foreground">
          No grade data yet.
        </p>
      ) : (
        <div className="grid gap-4 p-5">
          <div className="flex h-8 w-full overflow-hidden rounded-full">
            {rows.map((r) => {
              const color = GRADE_COLORS[r.grade] ?? "#5B6A4F";
              return (
                <div
                  key={r.grade}
                  title={`${r.grade}: ${r.count} (${r.percentage}%)`}
                  className="h-full"
                  style={{
                    width: `${Math.max(0.5, r.percentage)}%`,
                    backgroundColor: color,
                  }}
                />
              );
            })}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {rows.map((r) => (
              <div
                key={r.grade}
                className="flex items-center gap-2 rounded-lg border border-border-soft bg-card px-3 py-2"
              >
                <span
                  className="size-3 rounded-full"
                  style={{ backgroundColor: GRADE_COLORS[r.grade] ?? "#5B6A4F" }}
                />
                <span className="font-mono text-sm font-semibold text-foreground">
                  {r.grade}
                </span>
                <span className="ml-auto text-xs tabular-nums text-muted-foreground">
                  {r.count} · {r.percentage}%
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function AtRiskStudents({
  rows,
  isLoading,
}: {
  rows: {
    studentId: string;
    firstName: string;
    lastName: string;
    className: string | null;
    sectionName: string | null;
    subjectsFailed: number;
    percentage: number;
    guardianPhone: string | null;
  }[];
  isLoading: boolean;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
      <header className="flex items-center gap-2 border-b border-border-soft bg-warning-bg/40 px-5 py-3">
        <AlertTriangle className="size-4 text-warning-fg" />
        <h2 className="text-sm font-semibold text-foreground">At-risk students</h2>
        <span className="text-xs text-muted-foreground">
          (more than 2 subjects failed or under 50%)
        </span>
      </header>
      {isLoading ? (
        <div className="p-5">
          <Skeleton className="h-24" />
        </div>
      ) : rows.length === 0 ? (
        <p className="p-6 text-center text-sm text-muted-foreground">
          No students under the threshold — nice work.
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
                <th className="px-3 py-3 text-right font-semibold">
                  Subjects failed
                </th>
                <th className="px-3 py-3 text-right font-semibold">%</th>
                <th className="px-3 py-3 text-left font-semibold">Guardian</th>
                <th className="px-5 py-3 text-right font-semibold">Notify</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.studentId}
                  className="border-b border-border-soft last:border-b-0 transition hover:bg-primary-50/30"
                >
                  <td className="px-5 py-3 align-middle">
                    <Link
                      href={`#`}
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
                  <td className="px-3 py-3 text-right align-middle tabular-nums text-danger-fg">
                    {r.subjectsFailed}
                  </td>
                  <td className="px-3 py-3 text-right align-middle tabular-nums font-semibold text-warning-fg">
                    {r.percentage.toFixed(1)}%
                  </td>
                  <td className="px-3 py-3 align-middle font-mono text-xs text-muted-foreground">
                    {r.guardianPhone ?? "—"}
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
