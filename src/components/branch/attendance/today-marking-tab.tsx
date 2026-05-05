// Today's marking — grid of section cards. Each card sums the section's
// enrolment vs. how many records have a non-not_marked status, so the
// teacher can see at a glance which sections are done.
"use client";
import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, Lock, CalendarCheck, Clock4 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";

const STATUS_TINTS: Record<string, string> = {
  not_started: "bg-background-subtle text-muted-foreground ring-border-soft",
  in_progress: "bg-info-bg text-info-fg ring-info/20",
  complete: "bg-success-bg text-success-fg ring-success/20",
  locked: "bg-warning-bg text-warning-fg ring-warning/20",
};

const STATUS_LABELS: Record<string, string> = {
  not_started: "Not started",
  in_progress: "In progress",
  complete: "Complete",
  locked: "Locked",
};

export function TodayMarkingTab({
  branchId,
  canMark,
}: {
  branchId: string;
  canMark: boolean;
}) {
  const list = trpc.attendance.todaySessionsForBranch.useQuery({ branchId });
  const getOrCreate = trpc.attendance.getOrCreateSession.useMutation();

  async function startMarking(sectionId: string) {
    if (!canMark) return;
    const session = await getOrCreate.mutateAsync({
      branchId,
      sectionId,
      date: new Date(),
    });
    window.location.href = `/b/${branchId}/attendance/mark/${session.id}`;
  }

  if (list.isLoading) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-32 rounded-xl" />
        ))}
      </div>
    );
  }

  if (!list.data || list.data.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border-soft bg-card p-10 text-center">
        <CalendarCheck className="mx-auto size-8 text-tertiary-foreground" />
        <h2 className="mt-3 text-base font-semibold text-foreground">
          No active sections yet
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Configure classes + sections from Branch settings to start marking.
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {list.data.map((row, i) => {
        const pct =
          row.totalEnrolled === 0
            ? 0
            : Math.round((row.marked / row.totalEnrolled) * 100);
        const isLocked = row.status === "locked";
        return (
          <motion.div
            key={row.sectionId}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, delay: i * 0.03 }}
            className="group flex flex-col rounded-xl border border-border-soft bg-card p-4 shadow-[0_1px_0_rgba(20,26,16,0.03)] transition hover:border-primary-300"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="truncate text-sm font-semibold text-foreground">
                  {row.className} · {row.sectionName}
                </h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {row.totalEnrolled === 0
                    ? "No students"
                    : `${row.marked}/${row.totalEnrolled} marked`}
                </p>
              </div>
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ring-1 ring-inset",
                  STATUS_TINTS[row.status],
                )}
              >
                {STATUS_LABELS[row.status]}
              </span>
            </div>

            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-background-subtle">
              <div
                className={cn(
                  "h-full rounded-full transition-[width]",
                  pct >= 100
                    ? "bg-success"
                    : pct >= 1
                      ? "bg-info"
                      : "bg-tertiary-foreground",
                )}
                style={{ width: `${Math.max(2, pct)}%` }}
              />
            </div>

            <div className="mt-3 flex items-center justify-between">
              <span className="text-[11px] text-muted-foreground">
                {pct}%
              </span>
              {row.totalEnrolled === 0 ? (
                <span className="text-xs text-muted-foreground">
                  Add students first
                </span>
              ) : isLocked ? (
                <Link
                  href={`/b/${branchId}/attendance/mark/${row.sessionId}`}
                  className="inline-flex items-center gap-1 rounded-lg bg-background-subtle px-2.5 py-1 text-xs font-medium text-muted-foreground transition hover:text-foreground"
                >
                  <Lock className="size-3" />
                  View
                </Link>
              ) : row.sessionId ? (
                <Link
                  href={`/b/${branchId}/attendance/mark/${row.sessionId}`}
                  className="inline-flex items-center gap-1 rounded-lg bg-primary-50 px-2.5 py-1 text-xs font-medium text-primary-700 transition hover:bg-primary-100"
                >
                  <Clock4 className="size-3" />
                  Continue
                  <ArrowRight className="size-3" />
                </Link>
              ) : (
                <button
                  onClick={() => startMarking(row.sectionId)}
                  disabled={!canMark || getOrCreate.isPending}
                  className="inline-flex items-center gap-1 rounded-lg bg-primary-700 px-2.5 py-1 text-xs font-medium text-primary-foreground transition hover:bg-primary-800 disabled:opacity-60"
                >
                  Mark attendance
                  <ArrowRight className="size-3" />
                </button>
              )}
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
