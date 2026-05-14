// Inline capacity banner that sits above the student list. Smaller
// than the import-page gauge — single line + thin progress bar. Tone
// flips amber/red at 90% / over capacity. Always renders a "Bulk
// import" CTA so the operator has a direct path to load more.
"use client";
import * as React from "react";
import Link from "next/link";
import { Upload } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";

export function CapacityBanner({ branchId }: { branchId: string }) {
  const query = trpc.branch.studentLimitInfo.useQuery({ branchId });
  if (query.isLoading) {
    return (
      <div className="h-10 animate-pulse rounded-lg bg-background-subtle" />
    );
  }
  if (!query.data) return null;
  const info = query.data;
  const unlimited = info.limit === null;
  const percent = unlimited
    ? 0
    : Math.min(100, Math.round((info.currentCount / (info.limit ?? 1)) * 100));

  const tone =
    info.isOverLimit
      ? "danger"
      : percent >= 90 || info.isAtLimit
        ? "warning"
        : "ok";
  const barClass = {
    ok: "bg-success-fg",
    warning: "bg-warning-fg",
    danger: "bg-danger-fg",
  }[tone];

  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-soft bg-card px-3 py-2",
        tone === "danger" && "border-danger/40 bg-danger-bg/30",
        tone === "warning" && "border-warning/40 bg-warning-bg/30",
      )}
    >
      <div className="flex flex-1 flex-wrap items-center gap-3">
        <p className="text-sm tabular-nums">
          <span className="font-semibold text-foreground">
            {info.currentCount.toLocaleString()}
          </span>{" "}
          <span className="text-muted-foreground">
            of {unlimited ? "∞" : info.limit?.toLocaleString()} students
          </span>
          {!unlimited && (
            <span className="ml-2 text-xs text-muted-foreground">
              ({percent}%)
            </span>
          )}
        </p>
        {!unlimited && (
          <div className="h-1.5 min-w-[120px] flex-1 overflow-hidden rounded-full bg-background-subtle">
            <div
              className={cn("h-full transition-all", barClass)}
              style={{ width: `${percent}%` }}
              aria-label={`${percent}% of limit`}
            />
          </div>
        )}
        <span className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
          {info.planName} plan
        </span>
      </div>
      <Link
        href={`/b/${branchId}/students/import`}
        className="inline-flex items-center gap-1 rounded-lg border border-border-soft bg-card px-3 py-1.5 text-xs font-medium text-foreground transition hover:border-primary-300 hover:bg-primary-50"
      >
        <Upload className="size-3" />
        Bulk import
      </Link>
    </div>
  );
}
