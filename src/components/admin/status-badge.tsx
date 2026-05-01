// Coloured pill for subscription / institution statuses. Uses the brand
// semantic tokens: success for active, info for trialing, warning for past
// due, danger for cancelled/expired, muted for suspended.
import * as React from "react";
import { cn } from "@/lib/utils";

type Status =
  | "active"
  | "trialing"
  | "past_due"
  | "cancelled"
  | "expired"
  | "suspended"
  | string;

const STYLES: Record<string, string> = {
  active: "bg-success-bg text-success-fg ring-success/20",
  trialing: "bg-info-bg text-info-fg ring-info/20",
  past_due: "bg-warning-bg text-warning-fg ring-warning/20",
  cancelled: "bg-danger-bg text-danger-fg ring-danger/20",
  expired: "bg-danger-bg text-danger-fg ring-danger/20",
  suspended: "bg-muted text-muted-foreground ring-border",
};

const LABELS: Record<string, string> = {
  active: "Active",
  trialing: "Trialing",
  past_due: "Past due",
  cancelled: "Cancelled",
  expired: "Expired",
  suspended: "Suspended",
};

export function StatusBadge({ status, className }: { status: Status; className?: string }) {
  const style = STYLES[status] ?? "bg-muted text-muted-foreground ring-border";
  const label = LABELS[status] ?? status;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1",
        style,
        className,
      )}
    >
      {label}
    </span>
  );
}
