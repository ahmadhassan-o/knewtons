// PEMS-style quick-actions card. Gradient header strip + white body with
// a 2-column grid of action items (icon + title + subtitle + arrow).
"use client";
import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, Zap } from "lucide-react";
import { cn } from "@/lib/utils";

export type QuickAction = {
  href: string;
  title: string;
  subtitle?: string;
  // Pass JSX (e.g. <UserPlus className="size-4" />). Using ReactNode keeps
  // this serializable across the Server→Client boundary; passing a function
  // (React.ComponentType) trips React's serialization check.
  icon: React.ReactNode;
};

export function QuickActionsGrid({
  title = "Quick actions",
  subtitle = "Common tasks at your fingertips.",
  actions,
  className,
}: {
  title?: string;
  subtitle?: string;
  actions: QuickAction[];
  className?: string;
}) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border border-black/[0.04] bg-white shadow-[0_1px_3px_0_rgba(0,0,0,0.04),0_1px_2px_0_rgba(0,0,0,0.02)]",
        className,
      )}
    >
      <div className="flex items-start gap-3 bg-gradient-to-r from-primary-600 to-primary-700 px-5 py-4 text-white">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-white/15 text-white">
          <Zap className="size-4" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold leading-tight">{title}</p>
          <p className="mt-0.5 text-xs leading-snug text-white/75">{subtitle}</p>
        </div>
      </div>
      <ul className="grid grid-cols-1 divide-y divide-gray-100 sm:grid-cols-2 sm:divide-y-0 sm:[&>li:nth-child(odd)]:border-r sm:[&>li]:border-gray-100 sm:[&>li:not(:nth-last-child(-n+2))]:border-b">
        {actions.map((a, i) => (
          <motion.li
            key={a.href + a.title}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: i * 0.04, ease: [0.16, 1, 0.3, 1] }}
          >
            <Link
              href={a.href}
              className="group/qa flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-gray-50"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary-50 text-primary-600 transition-colors group-hover/qa:bg-primary-100">
                {a.icon}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-gray-900">{a.title}</p>
                {a.subtitle && (
                  <p className="truncate text-xs text-gray-500">{a.subtitle}</p>
                )}
              </div>
              <ArrowRight className="size-3.5 shrink-0 text-gray-400 transition-transform group-hover/qa:translate-x-0.5 group-hover/qa:text-primary-600" />
            </Link>
          </motion.li>
        ))}
      </ul>
    </div>
  );
}
