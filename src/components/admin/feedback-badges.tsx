// Tiny presentational helpers shared by the feedback list + detail.
// Keeps colour mappings + labels in one place so the list and the
// detail page can't drift apart.
import * as React from "react";
import { Bug, Lightbulb, MessageSquare } from "lucide-react";
import { cn } from "@/lib/utils";

export type FeedbackType = "bug" | "feature" | "feedback";
export type FeedbackStatus = "new" | "in_progress" | "resolved" | "wont_fix";
export type FeedbackSeverity = "low" | "medium" | "high" | "critical";

export const TYPE_META: Record<
  FeedbackType,
  { label: string; icon: React.ComponentType<{ className?: string }>; tint: string }
> = {
  bug: {
    label: "Bug",
    icon: Bug,
    tint: "bg-danger-bg text-danger-fg ring-danger/20",
  },
  feature: {
    label: "Feature",
    icon: Lightbulb,
    tint: "bg-info-bg text-info-fg ring-info/20",
  },
  feedback: {
    label: "Feedback",
    icon: MessageSquare,
    tint: "bg-primary-100 text-primary-700 ring-primary-200",
  },
};

export const STATUS_META: Record<
  FeedbackStatus,
  { label: string; tint: string }
> = {
  new: {
    label: "New",
    tint: "bg-info-bg text-info-fg ring-info/20",
  },
  in_progress: {
    label: "In progress",
    tint: "bg-warning-bg text-warning-fg ring-warning/20",
  },
  resolved: {
    label: "Resolved",
    tint: "bg-success-bg text-success-fg ring-success/20",
  },
  wont_fix: {
    label: "Won't fix",
    tint: "bg-background-subtle text-tertiary-foreground ring-border-soft",
  },
};

export const SEVERITY_META: Record<
  FeedbackSeverity,
  { label: string; tint: string }
> = {
  low: {
    label: "Low",
    tint: "bg-background-subtle text-tertiary-foreground ring-border-soft",
  },
  medium: {
    label: "Medium",
    tint: "bg-info-bg text-info-fg ring-info/20",
  },
  high: {
    label: "High",
    tint: "bg-warning-bg text-warning-fg ring-warning/20",
  },
  critical: {
    label: "Critical",
    tint: "bg-danger-bg text-danger-fg ring-danger/20",
  },
};

export function TypeBadge({
  type,
  className,
}: {
  type: FeedbackType;
  className?: string;
}) {
  const meta = TYPE_META[type];
  const Icon = meta.icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
        meta.tint,
        className,
      )}
    >
      <Icon className="size-3" />
      {meta.label}
    </span>
  );
}

export function StatusPill({
  status,
  className,
}: {
  status: FeedbackStatus;
  className?: string;
}) {
  const meta = STATUS_META[status];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
        meta.tint,
        className,
      )}
    >
      {meta.label}
    </span>
  );
}

export function SeverityPill({
  severity,
  className,
}: {
  severity: FeedbackSeverity;
  className?: string;
}) {
  const meta = SEVERITY_META[severity];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium uppercase tracking-[0.08em] ring-1 ring-inset",
        meta.tint,
        className,
      )}
    >
      {meta.label}
    </span>
  );
}
