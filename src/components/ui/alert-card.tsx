// Soft tinted state card — used for "low stock"-style alerts on dashboards.
// Icon left, title + message stacked, optional "View all →" link top-right.
"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

export type AlertCardTone = "warning" | "success" | "info" | "danger" | "brand";

const TONE_STYLES: Record<
  AlertCardTone,
  { wrap: string; icon: string; cta: string }
> = {
  warning: {
    wrap: "bg-amber-50 ring-amber-100",
    icon: "bg-amber-100 text-amber-700",
    cta: "text-amber-700 hover:text-amber-800",
  },
  success: {
    wrap: "bg-emerald-50 ring-emerald-100",
    icon: "bg-emerald-100 text-emerald-700",
    cta: "text-emerald-700 hover:text-emerald-800",
  },
  info: {
    wrap: "bg-sky-50 ring-sky-100",
    icon: "bg-sky-100 text-sky-700",
    cta: "text-sky-700 hover:text-sky-800",
  },
  danger: {
    wrap: "bg-red-50 ring-red-100",
    icon: "bg-red-100 text-red-700",
    cta: "text-red-700 hover:text-red-800",
  },
  brand: {
    wrap: "bg-primary-50 ring-primary-100",
    icon: "bg-primary-100 text-primary-700",
    cta: "text-primary-700 hover:text-primary-800",
  },
};

export function AlertCard({
  tone = "warning",
  icon,
  title,
  description,
  ctaLabel = "View all",
  ctaHref,
  className,
}: {
  tone?: AlertCardTone;
  icon: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  ctaLabel?: string;
  ctaHref?: string;
  className?: string;
}) {
  const styles = TONE_STYLES[tone];
  return (
    <div
      className={cn(
        "relative flex items-start gap-3 rounded-xl p-4 ring-1 ring-inset",
        styles.wrap,
        className,
      )}
    >
      <span
        className={cn(
          "grid size-9 shrink-0 place-items-center rounded-lg",
          styles.icon,
        )}
      >
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <p className="text-sm font-semibold text-gray-900">{title}</p>
          {ctaHref && (
            <Link
              href={ctaHref}
              className={cn(
                "inline-flex shrink-0 items-center gap-0.5 text-xs font-medium",
                styles.cta,
              )}
            >
              {ctaLabel}
              <ArrowRight className="size-3" />
            </Link>
          )}
        </div>
        {description && (
          <p className="mt-0.5 text-xs text-gray-600">{description}</p>
        )}
      </div>
    </div>
  );
}
