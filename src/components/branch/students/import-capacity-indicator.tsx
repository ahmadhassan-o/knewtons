// Capacity gauge for the bulk-import page. Larger format than the
// inline banner on the student list — shows the full breakdown
// (current / limit / plan name) plus a colour-coded progress bar.
//
// When the plan is unlimited (limit === null) we render the same card
// but with a flat "Unlimited" message and no progress bar.
"use client";
import * as React from "react";
import { cn } from "@/lib/utils";

type Info = {
  currentCount: number;
  limit: number | null;
  planName: string;
  remaining: number | null;
  isOverLimit: boolean;
  isAtLimit: boolean;
};

export function ImportCapacityIndicator({
  info,
  attempting,
}: {
  info: Info;
  attempting?: number;
}) {
  const unlimited = info.limit === null;
  const projected = info.currentCount + (attempting ?? 0);
  const percent = unlimited
    ? 0
    : Math.min(100, Math.round((projected / (info.limit ?? 1)) * 100));

  // Colour scheme: 0–60% calm, 60–89% amber, 90%+ red. Over the limit
  // gets the loud red treatment.
  const tone =
    info.isOverLimit || projected > (info.limit ?? Infinity)
      ? "danger"
      : percent >= 90 || info.isAtLimit
        ? "warning"
        : percent >= 60
          ? "caution"
          : "ok";

  const barClass = {
    ok: "bg-success-fg",
    caution: "bg-primary-700",
    warning: "bg-warning-fg",
    danger: "bg-danger-fg",
  }[tone];

  return (
    <div
      className={cn(
        "rounded-xl border border-border-soft bg-card p-4 shadow-[0_1px_0_rgba(20,26,16,0.03)]",
        tone === "danger" && "border-danger/40 bg-danger-bg/30",
        tone === "warning" && "border-warning/40 bg-warning-bg/30",
      )}
    >
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Branch capacity
          </p>
          <p className="mt-0.5 text-base font-bold tabular-nums text-foreground md:text-lg">
            {info.currentCount.toLocaleString()}{" "}
            <span className="text-muted-foreground">
              of {unlimited ? "∞" : info.limit?.toLocaleString()} students
            </span>
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {unlimited
              ? `Unlimited (${info.planName} plan)`
              : `${info.planName} plan · ${(info.remaining ?? 0).toLocaleString()} remaining`}
          </p>
        </div>
        {!unlimited && attempting !== undefined && attempting > 0 && (
          <p className="text-xs text-muted-foreground">
            Adding{" "}
            <span className="font-semibold tabular-nums text-foreground">
              {attempting.toLocaleString()}
            </span>{" "}
            → would total{" "}
            <span
              className={cn(
                "font-semibold tabular-nums",
                projected > (info.limit ?? Infinity)
                  ? "text-danger-fg"
                  : "text-foreground",
              )}
            >
              {projected.toLocaleString()}
            </span>
          </p>
        )}
      </div>

      {!unlimited && (
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-background-subtle">
          <div
            className={cn("h-full transition-all", barClass)}
            style={{ width: `${percent}%` }}
            aria-label={`${percent}% of limit`}
          />
        </div>
      )}

      {info.isOverLimit && (
        <p className="mt-2 text-xs text-danger-fg">
          You're already over your plan limit. Adding more students is
          blocked until you upgrade or archive existing rows.
        </p>
      )}
    </div>
  );
}
