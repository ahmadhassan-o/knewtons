// Recent-activity widget. Today the items are seeded from the institution
// row + memberships + academic year data the dashboard already fetched —
// "real" activity logging lands when we have an events table. Each row
// slides in with a small stagger; a "Live" pulse mirrors the admin
// dashboard so the two surfaces feel coherent.
"use client";
import * as React from "react";
import { motion } from "framer-motion";
import { Building2, GitBranch, Calendar, UserPlus, Hourglass } from "lucide-react";

export type ActivityItem = {
  kind: "institution" | "branch" | "academic_year" | "team" | "wait";
  message: string;
  time: string;
};

const ICONS: Record<ActivityItem["kind"], React.ReactNode> = {
  institution: <Building2 className="size-3.5" />,
  branch: <GitBranch className="size-3.5" />,
  academic_year: <Calendar className="size-3.5" />,
  team: <UserPlus className="size-3.5" />,
  wait: <Hourglass className="size-3.5" />,
};

export function ActivityWidget({ items }: { items: ActivityItem[] }) {
  return (
    <aside className="rounded-xl border border-border-soft bg-card p-5 shadow-[0_1px_0_rgba(20,26,16,0.03)]">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-base font-semibold tracking-tight text-foreground md:text-lg">
          Recent activity
        </h2>
        <span className="relative inline-flex items-center gap-1 rounded-full bg-success-bg px-1.5 py-[2px] text-[9px] font-semibold uppercase tracking-[0.12em] text-success-fg">
          <span className="km-pulse inline-block size-1.5 rounded-full bg-success" />
          Live
        </span>
      </div>
      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border-soft bg-background-subtle px-3 py-6 text-center text-xs text-muted-foreground">
          Activity will appear here as you use Knewtons.
        </p>
      ) : (
        <ul className="space-y-2.5">
          {items.map((a, i) => (
            <motion.li
              key={`${a.message}-${i}`}
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.32, delay: i * 0.05, ease: [0.16, 1, 0.3, 1] }}
              className="flex items-start gap-3"
            >
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary-100 text-primary-700">
                {ICONS[a.kind]}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-sm leading-snug text-foreground">{a.message}</div>
                <div className="mt-0.5 text-[11px] text-tertiary-foreground">{a.time}</div>
              </div>
            </motion.li>
          ))}
        </ul>
      )}
    </aside>
  );
}
