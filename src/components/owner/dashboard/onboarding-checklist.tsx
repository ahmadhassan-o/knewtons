/**
 * @deprecated No longer mounted on any dashboard — replaced by contextual
 * SetupGate blockers at action entry points (exams, tests, attendance,
 * vouchers, payroll). Kept on disk for reference / potential repurposing.
 */
// Post-onboarding "complete your setup" card. The wizard required four
// core steps (institution, head office, academic year, trial subscription)
// so those are pre-checked when this component mounts; the others are
// suggestions that link the owner back to the relevant module.
//
// We hide the entire card when every item is complete — the goal is for
// the dashboard to "graduate" out of this prompt over time, not nag the
// owner forever.
"use client";
import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export type ChecklistItem = {
  label: string;
  done: boolean;
  /** Optional CTA — clicking jumps the owner to the module that finishes
      this step. Items without `href` are status-only (e.g. "Institution
      details set" — they're just acknowledging completed work). */
  href?: string;
};

export function OnboardingChecklist({ items }: { items: ChecklistItem[] }) {
  const allDone = items.every((i) => i.done);
  if (allDone) return null;

  const completed = items.filter((i) => i.done).length;

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
      className="rounded-xl border border-border-soft bg-card p-5 shadow-[0_1px_0_rgba(20,26,16,0.03)]"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold tracking-tight text-foreground md:text-lg">
          Complete your setup
        </h2>
        <span className="text-xs text-muted-foreground">
          {completed} of {items.length}
        </span>
      </div>
      <ul className="mt-4 space-y-2">
        {items.map((item, i) => {
          const inner = (
            <span className="flex items-center gap-3">
              <span
                className={cn(
                  "grid size-5 shrink-0 place-items-center rounded-full",
                  item.done
                    ? "bg-success-bg text-success-fg"
                    : "border border-primary-200 bg-card text-tertiary-foreground",
                )}
              >
                {item.done && <Check className="size-3" />}
              </span>
              <span
                className={cn(
                  "text-sm",
                  item.done
                    ? "text-muted-foreground line-through decoration-muted-foreground/50"
                    : "text-foreground",
                )}
              >
                {item.label}
              </span>
            </span>
          );
          return (
            <motion.li
              key={`${item.label}-${i}`}
              initial={{ opacity: 0, x: 8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.28, delay: i * 0.04, ease: [0.16, 1, 0.3, 1] }}
              className="rounded-md"
            >
              {item.href && !item.done ? (
                <Link
                  href={item.href}
                  className="-mx-2 flex items-center justify-between gap-3 rounded-md px-2 py-1.5 transition-colors hover:bg-primary-50"
                >
                  {inner}
                  <span className="text-xs font-medium text-primary-700">Start →</span>
                </Link>
              ) : (
                <span className="-mx-2 flex items-center justify-between gap-3 px-2 py-1.5">
                  {inner}
                </span>
              )}
            </motion.li>
          );
        })}
      </ul>
    </motion.section>
  );
}
