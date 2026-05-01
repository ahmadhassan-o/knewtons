// Big-number stat card. Indigo numerals, slate label, subtle border. Optional
// trend chip on the right; pass a `hint` for a small caption underneath the
// number (e.g. "Across all tenants").
import * as React from "react";
import { cn } from "@/lib/utils";

type MetricCardProps = {
  label: string;
  value: number | string;
  trend?: { delta: string; direction: "up" | "down" | "flat" };
  hint?: string;
  hintTitle?: string;
  className?: string;
};

export function MetricCard({ label, value, trend, hint, hintTitle, className }: MetricCardProps) {
  const trendColor =
    trend?.direction === "up"
      ? "bg-success-bg text-success-fg"
      : trend?.direction === "down"
        ? "bg-danger-bg text-danger-fg"
        : "bg-muted text-muted-foreground";

  return (
    <div className={cn("rounded-xl border border-border bg-background p-5 shadow-sm", className)}>
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
          {label}
        </span>
        {trend && (
          <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", trendColor)}>
            {trend.delta}
          </span>
        )}
      </div>
      <div className="mt-3 text-3xl font-bold tracking-tight tabular-nums text-primary-700">
        {value}
      </div>
      {hint && (
        <p className="mt-1.5 text-xs text-muted-foreground" title={hintTitle}>
          {hint}
        </p>
      )}
    </div>
  );
}
