// Big "hero" stat card used at the top of dashboards. PEMS-style: uppercase
// eyebrow label, oversized value, comparison line, and a soft sparkline on
// the right edge. Server-renderable — sparkline is a hand-rolled SVG that
// auto-pads. Use the Framer entrance animation by passing `index`.
"use client";
import * as React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

export type PrimaryStatCardProps = {
  /** Uppercase eyebrow, e.g. "TOTAL FEES COLLECTED · THIS MONTH". */
  eyebrow: string;
  /** Big primary value. */
  value: React.ReactNode;
  /** Comparison line below the value, e.g. "vs last month: Rs Y · X invoices finalized". */
  comparison?: React.ReactNode;
  /** Optional 7+ point trend series for the sparkline. */
  series?: number[];
  /** Optional small accent icon shown next to the eyebrow. */
  icon?: React.ReactNode;
  className?: string;
};

export function PrimaryStatCard({
  eyebrow,
  value,
  comparison,
  series,
  icon,
  className,
}: PrimaryStatCardProps) {
  const hasSeries = !!series && series.length >= 2;
  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      className={cn(
        "relative overflow-hidden rounded-2xl border border-black/[0.04] bg-white p-6 shadow-[0_1px_3px_0_rgba(0,0,0,0.04),0_1px_2px_0_rgba(0,0,0,0.02)]",
        className,
      )}
    >
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0 flex-1">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-gray-500">
            {icon && <span className="text-primary-500">{icon}</span>}
            {eyebrow}
          </p>
          <p className="mt-3 text-3xl font-semibold leading-tight tracking-tight tabular-nums text-gray-900 md:text-[34px]">
            {value}
          </p>
          {comparison && (
            <p className="mt-2 text-xs text-gray-500">{comparison}</p>
          )}
        </div>

        {hasSeries && (
          <div className="hidden shrink-0 md:block">
            <BigSparkline series={series} />
          </div>
        )}
      </div>
    </motion.section>
  );
}

/**
 * Larger sparkline used by the hero card — includes a soft gradient fill
 * under the line so it reads as a chart, not a tally. Falls back to a flat
 * placeholder line when every point is zero.
 */
function BigSparkline({
  series,
  width = 200,
  height = 56,
}: {
  series: number[];
  width?: number;
  height?: number;
}) {
  const allZero = series.every((v) => v === 0);
  const max = Math.max(...series, 1);
  const min = Math.min(...series, 0);
  const range = max - min || 1;
  const step = width / Math.max(1, series.length - 1);
  const pad = 4;
  const innerH = height - pad * 2;

  const points = series.map((v, i) => {
    const x = i * step;
    const y = pad + innerH - ((v - min) / range) * innerH;
    return { x, y };
  });
  const linePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");
  const areaPath =
    `${linePath} L ${(points[points.length - 1]?.x ?? 0).toFixed(1)} ${height} ` +
    `L 0 ${height} Z`;

  const id = React.useId();
  const gradId = `spark-grad-${id}`;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden
      className={cn("shrink-0", allZero && "opacity-50")}
    >
      <defs>
        <linearGradient id={gradId} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.22" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g className={allZero ? "text-gray-300" : "text-primary-500"}>
        <path d={areaPath} fill={`url(#${gradId})`} />
        <path
          d={linePath}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}
