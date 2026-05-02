// Friendly placeholder for routes whose modules haven't shipped yet. The
// owner shell links to all of these so the sidebar feels complete; each
// page just renders this card so users see something coherent instead of a
// 404. The phase label corresponds to our internal roadmap (A → fees, B →
// attendance, etc.) and is purely informational.
"use client";
import * as React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

export type ComingSoonProps = {
  title: string;
  description: string;
  /** e.g. "Phase A — coming next". Omit to suppress the badge. */
  phase?: string;
  icon: React.ReactNode;
  /** Override the body line under the description. */
  hint?: string;
  className?: string;
};

export function ComingSoon({
  title,
  description,
  phase,
  icon,
  hint = "We're working on this — stay tuned.",
  className,
}: ComingSoonProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
      className={cn("mx-auto w-full max-w-xl py-10", className)}
    >
      <div className="relative rounded-2xl border border-border-soft bg-card p-8 text-center shadow-[0_1px_0_rgba(20,26,16,0.03)] sm:p-10">
        {/* Subtle moss accent dots in the corners — a small visual rhythm
            that ties the placeholder back to the marketing surface. */}
        <span
          aria-hidden
          className="km-pulse absolute right-4 top-4 size-1.5 rounded-full bg-primary-300"
        />
        <span
          aria-hidden
          className="km-pulse absolute left-4 bottom-4 size-1.5 rounded-full bg-accent/70"
          style={{ animationDelay: "0.4s" }}
        />

        <div className="mx-auto grid size-16 place-items-center rounded-full bg-primary-100 text-primary-700">
          <span className="[&>svg]:size-7">{icon}</span>
        </div>

        <h1 className="mt-5 text-balance text-2xl font-bold tracking-tight text-foreground md:text-3xl">
          {title}
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground md:text-base">
          {description}
        </p>

        {phase && (
          <span className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-primary-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-primary-700">
            {phase}
          </span>
        )}

        <p className="mt-5 text-xs text-tertiary-foreground">{hint}</p>
      </div>
    </motion.div>
  );
}
