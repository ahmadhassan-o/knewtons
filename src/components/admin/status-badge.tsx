// Coloured pill for subscription / institution statuses. The colour map is the
// brand semantics agreed for admin: indigo for active, sky for trialing, amber
// for past-due, rose for cancelled/expired, slate for unknown.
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
  active: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  trialing: "bg-sky-50 text-sky-700 ring-sky-200",
  past_due: "bg-amber-50 text-amber-800 ring-amber-200",
  cancelled: "bg-rose-50 text-rose-700 ring-rose-200",
  expired: "bg-rose-50 text-rose-700 ring-rose-200",
  suspended: "bg-slate-100 text-slate-700 ring-slate-200",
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
  const style = STYLES[status] ?? "bg-slate-100 text-slate-700 ring-slate-200";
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
