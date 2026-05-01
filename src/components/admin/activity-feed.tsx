// Activity feed widget for the admin dashboard. When real activity events
// land we'll wire them in here; for now it shows seeded placeholders so the
// dashboard never feels empty. Items slide in from the right with a 60ms
// stagger; a "Live" pulsing dot in the title row mirrors the marketing site.
"use client";
import * as React from "react";
import { motion } from "framer-motion";
import {
  Sparkles,
  Layers,
  UserPlus,
  Hourglass,
  ServerCog,
} from "lucide-react";

type ActivityKind = "system" | "plan" | "feature" | "user" | "wait";
type Activity = {
  kind: ActivityKind;
  message: string;
  time: string;
};

const ICONS: Record<ActivityKind, React.ReactNode> = {
  system: <ServerCog className="size-3.5" />,
  plan: <Layers className="size-3.5" />,
  feature: <Sparkles className="size-3.5" />,
  user: <UserPlus className="size-3.5" />,
  wait: <Hourglass className="size-3.5" />,
};

const SEED: Activity[] = [
  { kind: "system", message: "Knewtons platform initialized", time: "now" },
  { kind: "plan", message: "Default plans seeded — Trial, Starter, Pro, Enterprise", time: "1m ago" },
  { kind: "feature", message: "9 features configured", time: "2m ago" },
  { kind: "user", message: "Ahmad Raja promoted to platform admin", time: "5m ago" },
  { kind: "wait", message: "Awaiting first tenant onboarding", time: "—" },
];

export function ActivityFeed({ activities = SEED }: { activities?: Activity[] }) {
  return (
    <div className="rounded-xl border border-admin bg-card p-5 shadow-[0_1px_0_rgba(20,26,16,0.03)]">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold tracking-tight text-foreground md:text-lg">
            Recent activity
          </h2>
          <span className="relative inline-flex items-center gap-1 rounded-full bg-success-bg px-1.5 py-[2px] text-[9px] font-semibold uppercase tracking-[0.12em] text-success-fg">
            <span className="km-pulse inline-block size-1.5 rounded-full bg-success" />
            Live
          </span>
        </div>
      </div>
      <ul className="space-y-2.5">
        {activities.map((a, i) => (
          <motion.li
            key={a.message}
            initial={{ opacity: 0, x: 12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.32, delay: i * 0.06, ease: [0.16, 1, 0.3, 1] }}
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
    </div>
  );
}
