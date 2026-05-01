// Big-number stat card for the platform-admin dashboard. Indigo accent on the
// label; numbers in slate-900. Optional trend chip on the right.
import * as React from "react";
import { cn } from "@/lib/utils";

type MetricCardProps = {
  label: string;
  value: number | string;
  trend?: { delta: string; direction: "up" | "down" | "flat" };
  hint?: string;
  className?: string;
};

export function MetricCard({ label, value, trend, hint, className }: MetricCardProps) {
  const trendColor =
    trend?.direction === "up"
      ? "text-emerald-700 bg-emerald-50 ring-emerald-200"
      : trend?.direction === "down"
        ? "text-rose-700 bg-rose-50 ring-rose-200"
        : "text-slate-700 bg-slate-50 ring-slate-200";

  return (
    <div className={cn("rounded-xl bg-white p-5 ring-1 ring-slate-200 shadow-sm", className)}>
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
          {label}
        </span>
        {trend && (
          <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium ring-1", trendColor)}>
            {trend.delta}
          </span>
        )}
      </div>
      <div className="mt-2 text-3xl font-semibold tracking-tight text-slate-900 tabular-nums">
        {value}
      </div>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}
