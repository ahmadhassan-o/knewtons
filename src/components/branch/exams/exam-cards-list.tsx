// Card grid of exams filtered to a status group. Server returns
// hydrated stats (classCount, studentCount, marksEnteredPct) so each
// card can show progress without per-card round trips.
"use client";
import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  GraduationCap,
  ArrowRight,
  CalendarRange,
  CheckCircle2,
} from "lucide-react";
import { format } from "date-fns";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";

const STATUS_TINTS: Record<string, string> = {
  planned: "bg-background-subtle text-muted-foreground ring-border-soft",
  in_progress: "bg-info-bg text-info-fg ring-info/20",
  marks_entry: "bg-warning-bg text-warning-fg ring-warning/20",
  published: "bg-success-bg text-success-fg ring-success/20",
  archived: "bg-background-subtle text-muted-foreground ring-border-soft",
};
const STATUS_LABELS: Record<string, string> = {
  planned: "Planned",
  in_progress: "In progress",
  marks_entry: "Marks entry",
  published: "Published",
  archived: "Archived",
};

const TYPE_LABELS: Record<string, string> = {
  annual: "Annual",
  term_with_final: "Term + final",
  term_weighted: "Term weighted",
  semester: "Semester",
  continuous: "Continuous",
};

type Status = "planned" | "in_progress" | "marks_entry" | "published" | "archived";

export function ExamCardsList({
  branchId,
  statuses,
  canManage,
}: {
  branchId: string;
  statuses: Status[];
  canManage: boolean;
}) {
  const list = trpc.exam.list.useQuery({ branchId, statuses });
  const isLoading = list.isLoading;
  const data = list.data ?? [];

  if (isLoading) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-44 rounded-xl" />
        ))}
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border-soft bg-card p-10 text-center">
        <GraduationCap className="mx-auto size-8 text-tertiary-foreground" />
        <h2 className="mt-3 text-base font-semibold text-foreground">
          {statuses.includes("published")
            ? "No published exams yet"
            : statuses.includes("archived")
              ? "Nothing archived"
              : "No active exams"}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {statuses.includes("archived")
            ? "Archived exams will land here."
            : "Create your first exam to start."}
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {data.map((e, i) => (
        <motion.div
          key={e.id}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, delay: i * 0.03 }}
          className="group flex flex-col rounded-xl border border-border-soft bg-card p-4 shadow-[0_1px_0_rgba(20,26,16,0.03)] transition hover:border-primary-300"
        >
          <header className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="truncate text-base font-semibold text-foreground">
                {e.name}
              </h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {TYPE_LABELS[e.examType] ?? e.examType}
                {e.termNumber !== null && (
                  <> · Term {e.termNumber}</>
                )}
              </p>
            </div>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ring-1 ring-inset",
                STATUS_TINTS[e.status],
              )}
            >
              {STATUS_LABELS[e.status]}
            </span>
          </header>

          {e.startDate && e.endDate && (
            <p className="mt-3 inline-flex items-center gap-1 text-xs text-muted-foreground">
              <CalendarRange className="size-3" />
              {format(new Date(e.startDate), "MMM d")} —{" "}
              {format(new Date(e.endDate), "MMM d, yyyy")}
            </p>
          )}

          <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-border-soft pt-3 text-xs">
            <Stat label="Classes" value={e.classCount} />
            <Stat label="Students" value={e.studentCount} />
            <Stat
              label="Marks"
              value={`${e.marksEnteredPct}%`}
              hint={
                e.marksEnteredPct === 100 ? (
                  <CheckCircle2 className="size-3 text-success-fg" />
                ) : null
              }
            />
          </dl>

          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-background-subtle">
            <div
              className={cn(
                "h-full rounded-full",
                e.marksEnteredPct >= 100
                  ? "bg-success"
                  : e.marksEnteredPct >= 1
                    ? "bg-info"
                    : "bg-tertiary-foreground",
              )}
              style={{ width: `${Math.max(2, e.marksEnteredPct)}%` }}
            />
          </div>

          <div className="mt-3 flex items-center justify-between">
            <Link
              href={`/b/${branchId}/exams/${e.id}`}
              className="inline-flex items-center gap-1 rounded-lg bg-primary-50 px-2.5 py-1 text-xs font-medium text-primary-700 transition hover:bg-primary-100"
            >
              Open <ArrowRight className="size-3" />
            </Link>
            {canManage && e.status === "marks_entry" && (
              <Link
                href={`/b/${branchId}/exams/${e.id}?subtab=marks`}
                className="text-xs font-medium text-primary-700 hover:underline"
              >
                Enter marks →
              </Link>
            )}
            {e.status === "published" && (
              <Link
                href={`/b/${branchId}/exams/${e.id}/result-cards`}
                className="text-xs font-medium text-primary-700 hover:underline"
              >
                Result cards →
              </Link>
            )}
          </div>
        </motion.div>
      ))}
    </div>
  );
}

function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: number | string;
  hint?: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] uppercase tracking-[0.08em] text-tertiary-foreground">
        {label}
      </dt>
      <dd className="mt-0.5 inline-flex items-center gap-1 text-sm font-semibold text-foreground tabular-nums">
        {value}
        {hint}
      </dd>
    </div>
  );
}
