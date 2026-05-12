// Two-column alert strip on the owner dashboard. Left: overdue fees summary
// (count from owner.institutionStats — no per-student list query exists yet,
// so we surface the headline number + link out). Right: a static reminder
// pointing at the exams module; this becomes data-driven when exam reminders
// land.
"use client";
import * as React from "react";
import { AlertTriangle, Calendar, CheckCircle2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { AlertCard } from "@/components/ui/alert-card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatPKR } from "@/lib/format";

export function OwnerAlertPair({
  defaultBranchId,
}: {
  defaultBranchId: string | null;
}) {
  const statsQuery = trpc.owner.institutionStats.useQuery();

  if (statsQuery.isLoading || !statsQuery.data) {
    return (
      <div className="grid gap-4 md:grid-cols-2">
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
      </div>
    );
  }

  const stats = statsQuery.data;
  const defaulters = stats.totalDefaulters;
  const overdueHref = defaultBranchId
    ? `/b/${defaultBranchId}/fees?tab=defaulters`
    : "/branches";

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {defaulters > 0 ? (
        <AlertCard
          tone="warning"
          icon={<AlertTriangle className="size-4" />}
          title={`Overdue fees · ${defaulters.toLocaleString()} ${defaulters === 1 ? "student" : "students"}`}
          description={`${formatPKR(stats.thisMonthPending)} still pending across active branches.`}
          ctaLabel="View defaulters"
          ctaHref={overdueHref}
        />
      ) : (
        <AlertCard
          tone="success"
          icon={<CheckCircle2 className="size-4" />}
          title="No overdue fees"
          description="Every student is up to date — nice work."
          ctaLabel="Open fees"
          ctaHref={overdueHref}
        />
      )}

      <AlertCard
        tone="info"
        icon={<Calendar className="size-4" />}
        title="Exam reminders"
        description="Exam-window reminders surface here once the exams calendar is in use."
        ctaLabel="Open exams"
        ctaHref={defaultBranchId ? `/b/${defaultBranchId}/exams` : "/branches"}
      />
    </div>
  );
}
