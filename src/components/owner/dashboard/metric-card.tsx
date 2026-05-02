// Owner-shell metric card. Visually similar to the admin one but uses the
// owner shell's surface tokens (bg-card on bg-background-admin) and never
// pulls in the admin-only "border-admin" colour. Sparkline is flat for now
// — the real series fills in when fees + attendance modules land.
"use client";
import * as React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { Sparkline } from "@/components/admin/sparkline";

export type OwnerMetricCardProps = {
  label: string;
  value: number | string;
  subtitle?: string;
  /** 7-point trend series for the sparkline. Pass a flat array of zeros if
      no real data yet — the sparkline auto-pads so it still reads. */
  series?: number[];
  index?: number;
  className?: string;
};

export function OwnerMetricCard({
  label,
  value,
  subtitle,
  series,
  index = 0,
  className,
}: OwnerMetricCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, delay: index * 0.05, ease: [0.16, 1, 0.3, 1] }}
      whileHover={{ y: -2 }}
      className={cn(
        "group/metric relative rounded-xl border border-border-soft bg-card p-4 shadow-[0_1px_0_rgba(20,26,16,0.03)] transition-shadow hover:shadow-[0_8px_24px_-12px_rgba(61,74,53,0.18)]",
        className,
      )}
    >
      <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
        {label}
      </span>
      <div className="mt-2 text-2xl font-bold leading-tight tracking-tight tabular-nums text-foreground">
        {value}
      </div>
      <div className="mt-2 flex items-end justify-between gap-3">
        {subtitle && (
          <p className="text-xs text-tertiary-foreground">{subtitle}</p>
        )}
        {series && series.length >= 2 && (
          <span className="ml-auto text-primary-300 transition-colors group-hover/metric:text-primary-600">
            <Sparkline series={series} />
          </span>
        )}
      </div>
    </motion.div>
  );
}
