// Right-side gradient panel used on dashboards. PEMS calls this the
// "financial overview" column — full-height card, deep brand gradient,
// title at the top, hero number in the middle, 2x2 stats grid at the bottom.
"use client";
import * as React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

export type SpotlightStat = {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
};

export function SpotlightPanel({
  eyebrow,
  rangeOptions,
  activeRange,
  onRangeChange,
  primaryLabel,
  primaryValue,
  primarySubtitle,
  stats,
  className,
}: {
  /** Small-caps label at the top, e.g. "INSTITUTION OVERVIEW". */
  eyebrow: string;
  /** Optional range pill toggles. Visual only — caller wires onRangeChange. */
  rangeOptions?: readonly string[];
  activeRange?: string;
  onRangeChange?: (next: string) => void;
  /** Hero number row. */
  primaryLabel: React.ReactNode;
  primaryValue: React.ReactNode;
  primarySubtitle?: React.ReactNode;
  /** Up to 4 stats; rendered as a 2x2 grid. */
  stats: SpotlightStat[];
  className?: string;
}) {
  return (
    <motion.aside
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      className={cn(
        "relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary-700 via-primary-800 to-primary-900 p-6 text-white shadow-[0_8px_30px_-12px_rgba(30,27,75,0.45)]",
        className,
      )}
    >
      {/* Decorative blobs for depth. */}
      <span
        aria-hidden
        className="pointer-events-none absolute -right-16 -top-16 size-48 rounded-full bg-white/5 blur-2xl"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute -bottom-20 -left-12 size-56 rounded-full bg-primary-500/20 blur-3xl"
      />

      <div className="relative flex items-center justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/70">
          {eyebrow}
        </p>
        {rangeOptions && rangeOptions.length > 0 && (
          <div className="inline-flex items-center gap-0.5 rounded-full bg-white/10 p-0.5 ring-1 ring-inset ring-white/10">
            {rangeOptions.map((r) => {
              const active = r === activeRange;
              return (
                <button
                  type="button"
                  key={r}
                  onClick={() => onRangeChange?.(r)}
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider transition-colors",
                    active
                      ? "bg-white text-primary-800"
                      : "text-white/70 hover:text-white",
                  )}
                >
                  {r}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="relative mt-6">
        <p className="text-xs text-white/70">{primaryLabel}</p>
        <p className="mt-1 text-3xl font-semibold leading-tight tracking-tight tabular-nums md:text-4xl">
          {primaryValue}
        </p>
        {primarySubtitle && (
          <p className="mt-1.5 text-xs text-white/65">{primarySubtitle}</p>
        )}
      </div>

      <div className="relative mt-7 grid grid-cols-2 gap-3">
        {stats.slice(0, 4).map((s, i) => (
          <motion.div
            key={`${s.label}-${i}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.1 + i * 0.05, ease: [0.16, 1, 0.3, 1] }}
            className="rounded-xl bg-white/8 p-3 ring-1 ring-inset ring-white/10"
          >
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-white/65">
              {s.label}
            </p>
            <p className="mt-1 text-lg font-semibold tabular-nums">
              {s.value}
            </p>
            {s.hint && (
              <p className="mt-0.5 text-[11px] text-white/60">{s.hint}</p>
            )}
          </motion.div>
        ))}
      </div>
    </motion.aside>
  );
}
