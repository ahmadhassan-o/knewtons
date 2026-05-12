// Coloured pill for subscription / institution statuses. Maps to the brand
// semantic tokens (success/info/warning/danger). Suspended uses a neutral
// background to read as "off" rather than red.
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
  active: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  trialing: "bg-sky-50 text-sky-700 ring-sky-200",
  past_due: "bg-amber-50 text-amber-700 ring-amber-200",
  cancelled: "bg-red-50 text-red-700 ring-red-200",
  expired: "bg-red-50 text-red-700 ring-red-200",
  suspended: "bg-gray-50 text-gray-700 ring-gray-200",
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
  const style = STYLES[status] ?? "bg-gray-50 text-gray-700 ring-gray-200";
  const label = LABELS[status] ?? status;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
        style,
        className,
      )}
    >
      {label}
    </span>
  );
}
