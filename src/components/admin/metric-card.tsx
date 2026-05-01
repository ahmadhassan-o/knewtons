// Big-number stat card for the platform-admin dashboard. The numeric value
// animates up on first scroll-into-view, the card lifts on hover, a gold dot
// fades in at the top-right, and an optional sparkline lights up alongside.
"use client";
import * as React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { Counter } from "@/components/marketing/counter";
import { Sparkline } from "@/components/admin/sparkline";

type MetricCardProps = {
  label: string;
  value: number | string;
  trend?: { delta: string; direction: "up" | "down" | "flat" };
  hint?: string;
  hintTitle?: string;
  /** When set, the value animates from 0 → value via Counter. */
  animateTo?: number;
  /** When set, used in the staggered entrance list (delays this card). */
  index?: number;
  /** 7-point trend series for the sparkline. Pass omit to hide the chart. */
  series?: number[];
  className?: string;
};

export function MetricCard({
  label,
  value,
  trend,
  hint,
  hintTitle,
  animateTo,
  index = 0,
  series,
  className,
}: MetricCardProps) {
  const trendColor =
    trend?.direction === "up"
      ? "bg-success-bg text-success-fg"
      : trend?.direction === "down"
        ? "bg-danger-bg text-danger-fg"
        : "bg-background-subtle text-tertiary-foreground";

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, delay: 0.05 * index, ease: [0.16, 1, 0.3, 1] }}
      whileHover={{ y: -2 }}
      className={cn(
        "group/metric relative rounded-xl border border-admin bg-card p-5 shadow-[0_1px_0_rgba(20,26,16,0.03)] transition-shadow hover:shadow-[0_8px_24px_-12px_rgba(61,74,53,0.18)]",
        className,
      )}
    >
      {/* Gold dot — appears on hover. */}
      <span
        aria-hidden
        className="absolute right-3 top-3 size-2 rounded-full bg-accent opacity-0 transition-opacity duration-200 group-hover/metric:opacity-100"
      />
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
          {label}
        </span>
        {trend && (
          <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", trendColor)}>
            {trend.delta}
          </span>
        )}
      </div>
      <div className="mt-3 text-2xl font-semibold leading-tight tracking-tight tabular-nums text-foreground md:text-3xl">
        {animateTo !== undefined ? <Counter to={animateTo} /> : value}
      </div>
      <div className="mt-2 flex items-end justify-between gap-3">
        {hint && (
          <p className="text-xs text-tertiary-foreground" title={hintTitle}>
            {hint}
          </p>
        )}
        {series && series.length >= 2 && (
          <span className="ml-auto text-primary-400 transition-colors group-hover/metric:text-primary-600">
            <Sparkline series={series} />
          </span>
        )}
      </div>
    </motion.div>
  );
}
