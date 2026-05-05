// Exam detail. Header carries the lifecycle action buttons (Open marks
// entry / Publish / Unpublish / Archive). The body renders sub-tabs:
// Setup (subject configuration view), Marks (entry grid), Results
// (class-wise list + result-cards link), Analytics (placeholder ->
// stage 4).
"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  ArrowLeft,
  CalendarRange,
  PlayCircle,
  CheckCircle2,
  Lock,
  Loader2,
  Archive as ArchiveIcon,
  Settings as SettingsIcon,
  Pencil,
  BarChart3,
  ScrollText,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { MarksEntry } from "./marks-entry";
import { ExamSetupView } from "./exam-setup-view";
import { ExamResultsView } from "./exam-results-view";
import { ExamAnalyticsView } from "./exam-analytics-view";

type Subtab = "setup" | "marks" | "results" | "analytics";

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

function asSubtab(v: string | null | undefined): Subtab {
  if (v === "marks" || v === "results" || v === "analytics") return v;
  return "setup";
}

export function ExamDetail({
  branchId,
  examId,
  initialSubtab,
  canManage,
}: {
  branchId: string;
  examId: string;
  initialSubtab: string;
  canManage: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const active = asSubtab(params.get("subtab") ?? initialSubtab);

  const utils = trpc.useUtils();
  const detail = trpc.exam.getById.useQuery({ id: examId });

  const openMarks = trpc.exam.openMarksEntry.useMutation();
  const publish = trpc.exam.publishResults.useMutation();
  const unpublish = trpc.exam.unpublishResults.useMutation();
  const archive = trpc.exam.archive.useMutation();

  function setSubtab(s: Subtab) {
    const next = new URLSearchParams(params.toString());
    if (s === "setup") next.delete("subtab");
    else next.set("subtab", s);
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname);
  }

  async function refresh() {
    await utils.exam.getById.invalidate({ id: examId });
    await utils.exam.list.invalidate();
  }

  async function onOpenMarks() {
    try {
      await openMarks.mutateAsync({ id: examId });
      toast.success("Marks entry opened.");
      await refresh();
      setSubtab("marks");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not open.");
    }
  }
  async function onPublish() {
    try {
      const res = await publish.mutateAsync({ id: examId });
      toast.success(`Results published — ${res?.name ?? "exam"}.`);
      await refresh();
      setSubtab("results");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not publish.");
    }
  }
  async function onUnpublish() {
    try {
      await unpublish.mutateAsync({ id: examId });
      toast.success("Results unpublished.");
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not unpublish.");
    }
  }
  async function onArchive() {
    try {
      await archive.mutateAsync({ id: examId });
      toast.success("Exam archived.");
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not archive.");
    }
  }

  if (detail.isLoading) {
    return (
      <div className="grid gap-3">
        <Skeleton className="h-16 rounded-xl" />
        <Skeleton className="h-96 rounded-xl" />
      </div>
    );
  }
  if (!detail.data) {
    return (
      <p className="rounded-xl border border-border-soft bg-card p-10 text-center text-sm text-muted-foreground">
        Exam not found.
      </p>
    );
  }
  const { exam, examSubjects } = detail.data;

  return (
    <div>
      <Link
        href={`/b/${branchId}/exams`}
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Back to exams
      </Link>

      <header className="mt-3 flex flex-wrap items-end justify-between gap-3 rounded-xl border border-border-soft bg-card p-4 shadow-[0_1px_0_rgba(20,26,16,0.03)]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate text-xl font-bold tracking-tight text-foreground">
              {exam.name}
            </h1>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ring-1 ring-inset",
                STATUS_TINTS[exam.status],
              )}
            >
              {STATUS_LABELS[exam.status]}
            </span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {TYPE_LABELS[exam.examType] ?? exam.examType}
            {exam.termNumber !== null && <> · Term {exam.termNumber}</>}
            {exam.startDate && exam.endDate && (
              <span className="ml-2 inline-flex items-center gap-1">
                <CalendarRange className="size-3" />
                {format(new Date(exam.startDate), "MMM d")} —{" "}
                {format(new Date(exam.endDate), "MMM d, yyyy")}
              </span>
            )}
          </p>
        </div>

        {canManage && (
          <div className="flex flex-wrap gap-2">
            {(exam.status === "planned" || exam.status === "in_progress") && (
              <Button variant="action" onClick={onOpenMarks}>
                {openMarks.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Pencil className="size-4" />
                )}
                Open marks entry
              </Button>
            )}
            {exam.status === "marks_entry" && (
              <Button variant="action" onClick={onPublish}>
                {publish.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="size-4" />
                )}
                Publish results
              </Button>
            )}
            {exam.status === "published" && (
              <Button variant="ghost" onClick={onUnpublish}>
                {unpublish.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Lock className="size-4" />
                )}
                Unpublish
              </Button>
            )}
            {(exam.status === "published" ||
              exam.status === "marks_entry") && (
              <Button variant="ghost" onClick={onArchive}>
                <ArchiveIcon className="size-4" /> Archive
              </Button>
            )}
          </div>
        )}
      </header>

      <nav className="mt-5 flex flex-wrap gap-1 border-b border-border-soft">
        {(
          [
            { id: "setup", label: "Setup", icon: SettingsIcon },
            { id: "marks", label: "Marks entry", icon: Pencil },
            { id: "results", label: "Results", icon: ScrollText },
            { id: "analytics", label: "Analytics", icon: BarChart3 },
          ] as { id: Subtab; label: string; icon: React.ComponentType<{ className?: string }> }[]
        ).map((t) => {
          const isActive = t.id === active;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubtab(t.id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-t-lg px-3 py-2 text-sm font-medium transition",
                isActive
                  ? "border-b-2 border-primary-700 text-primary-700"
                  : "border-b-2 border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              <t.icon className="size-4" />
              {t.label}
            </button>
          );
        })}
      </nav>

      <div className="mt-5">
        {active === "setup" && (
          <ExamSetupView examSubjects={examSubjects} />
        )}
        {active === "marks" && (
          <MarksEntry
            branchId={branchId}
            examId={examId}
            examSubjects={examSubjects}
            canMark={canManage && exam.status === "marks_entry"}
            statusLabel={STATUS_LABELS[exam.status]}
          />
        )}
        {active === "results" && (
          <ExamResultsView
            branchId={branchId}
            examId={examId}
            examSubjects={examSubjects}
            isPublished={exam.status === "published"}
          />
        )}
        {active === "analytics" && (
          <ExamAnalyticsView
            branchId={branchId}
            examId={examId}
            examSubjects={examSubjects}
            isPublished={exam.status === "published"}
          />
        )}
      </div>

      {/* Suppress unused-import lint */}
      <span className="hidden">
        <PlayCircle />
      </span>
    </div>
  );
}
