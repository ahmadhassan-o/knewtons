// Shared stat tile — PEMS-style big-number card. Used across owner, branch,
// and admin dashboards. Replaces the older shell-specific metric cards by
// composing the same visual language: uppercase label, large number, optional
// delta chip, optional subtle sparkline placeholder.
"use client";
import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowUpRight, ArrowDownRight, Minus } from "lucide-react";
import { cn } from "@/lib/utils";

export type StatCardTrend = {
  /** Pre-formatted text, e.g. "+12%" or "+0 this week". */
  delta: string;
  direction: "up" | "down" | "flat";
};

export type StatCardProps = {
  label: string;
  /** Big primary value. Pass a string for currency, number for counts. */
  value: number | string;
  /** Optional sub-line under the number — muted small text. */
  subtitle?: React.ReactNode;
  trend?: StatCardTrend;
  /** 7+ point series; if all zero we render a soft placeholder bar instead. */
  series?: number[];
  /** Optional href — turns the card into a link with a hover lift. */
  href?: string;
  /** Stagger index for entrance animation. */
  index?: number;
  className?: string;
  /** Optional small icon shown next to the label. */
  icon?: React.ReactNode;
};

const TREND_TONE: Record<StatCardTrend["direction"], string> = {
  up: "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200",
  down: "bg-red-50 text-red-700 ring-1 ring-inset ring-red-200",
  flat: "bg-gray-50 text-gray-600 ring-1 ring-inset ring-gray-200",
};

const TREND_ICON: Record<StatCardTrend["direction"], React.ReactNode> = {
  up: <ArrowUpRight className="size-3" />,
  down: <ArrowDownRight className="size-3" />,
  flat: <Minus className="size-3" />,
};

export function StatCard({
  label,
  value,
  subtitle,
  trend,
  series,
  href,
  index = 0,
  icon,
  className,
}: StatCardProps) {
  const inner = (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.32,
        delay: index * 0.05,
        ease: [0.16, 1, 0.3, 1],
      }}
      whileHover={href ? { y: -2 } : undefined}
      className={cn(
        "group/stat relative flex flex-col rounded-xl border border-black/[0.04] bg-white p-6 shadow-[0_1px_3px_0_rgba(0,0,0,0.04),0_1px_2px_0_rgba(0,0,0,0.02)] transition-shadow",
        href && "cursor-pointer hover:shadow-[0_8px_24px_-12px_rgba(70,65,188,0.18)]",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-gray-500">
          {icon && <span className="text-primary-500">{icon}</span>}
          {label}
        </span>
        {trend && (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums",
              TREND_TONE[trend.direction],
            )}
          >
            {TREND_ICON[trend.direction]}
            {trend.delta}
          </span>
        )}
      </div>
      <div className="mt-3 text-3xl font-semibold leading-tight tracking-tight tabular-nums text-gray-900">
        {value}
      </div>
      <div className="mt-2 flex items-end justify-between gap-3">
        {subtitle && (
          <p className="text-xs text-gray-500">{subtitle}</p>
        )}
        {series && series.length >= 2 && (
          <Sparkline series={series} />
        )}
      </div>
    </motion.div>
  );

  if (href) {
    return (
      <Link href={href} className="block">
        {inner}
      </Link>
    );
  }
  return inner;
}

/**
 * Tiny inline sparkline used inside StatCard. No tooltip — purely decorative.
 * Renders a soft placeholder line if every point is zero so the card doesn't
 * read empty.
 */
export function Sparkline({
  series,
  width = 72,
  height = 28,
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
  const points = series
    .map((v, i) => {
      const x = i * step;
      const y = height - ((v - min) / range) * height;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden
      className={cn(
        "shrink-0",
        allZero ? "text-gray-200" : "text-primary-400",
      )}
    >
      <polyline
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
}
