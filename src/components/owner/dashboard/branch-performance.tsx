// Owner-dashboard "Your branches" widget. Replaces the operational
// quick-actions row. Each card mirrors the /branches index card visually
// (same hover lift, same mini-stats) but is denser since the owner
// dashboard is showing many things at once. Caps at 6 — anything beyond
// that gets a "View all →" link to the full /branches page.
"use client";
import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Building2,
  ArrowRight,
  Users,
  GraduationCap,
  UsersRound,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type BranchPerf = {
  id: string;
  name: string;
  code: string;
  isHeadOffice: boolean;
  staffCount: number;
  classCount: number;
  studentCount: number;
};

const MAX_CARDS = 6;

export function BranchPerformance({
  branches,
}: {
  branches: BranchPerf[];
}) {
  const visible = branches.slice(0, MAX_CARDS);
  const hasMore = branches.length > MAX_CARDS;

  return (
    <section>
      <div className="mb-3 flex items-end justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          Your branches
        </h2>
        {hasMore && (
          <Link
            href="/branches"
            className="text-xs font-medium text-primary-700 transition hover:text-primary-800"
          >
            View all →
          </Link>
        )}
      </div>
      {branches.length === 0 ? (
        <EmptyState />
      ) : branches.length === 1 ? (
        // Single head-office state: prompt to expand.
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr]">
          <BranchCard branch={visible[0]} index={0} />
          <Link
            href="/settings/branches"
            className="group flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border-soft bg-card p-5 text-center text-sm text-muted-foreground transition hover:-translate-y-0.5 hover:border-primary-300 hover:bg-primary-50/40 hover:text-primary-700"
          >
            <Building2 className="size-5 text-tertiary-foreground transition group-hover:text-primary-700" />
            Add another branch to expand.
          </Link>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((b, i) => (
            <BranchCard key={b.id} branch={b} index={i} />
          ))}
        </div>
      )}
    </section>
  );
}

function BranchCard({ branch, index }: { branch: BranchPerf; index: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, delay: index * 0.04, ease: [0.16, 1, 0.3, 1] }}
      whileHover={{ y: -2 }}
      className={cn(
        "group relative flex flex-col rounded-xl border border-border-soft bg-card p-4 shadow-[0_1px_0_rgba(20,26,16,0.03)] transition-colors hover:border-primary-300",
      )}
    >
      <div className="flex items-start gap-2">
        <Building2 className="mt-0.5 size-4 shrink-0 text-primary-700" />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold tracking-tight text-foreground">
            {branch.name}
          </h3>
          <div className="mt-1 flex items-center gap-1.5">
            <span className="rounded bg-primary-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-primary-700">
              {branch.code}
            </span>
            {branch.isHeadOffice && (
              <span className="rounded-full bg-accent/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.12em] text-accent-foreground">
                HQ
              </span>
            )}
          </div>
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-border-soft pt-3 text-xs">
        <Stat icon={<Users className="size-3" />} label="Staff" value={branch.staffCount} />
        <Stat
          icon={<GraduationCap className="size-3" />}
          label="Classes"
          value={branch.classCount}
        />
        <Stat
          icon={<UsersRound className="size-3" />}
          label="Students"
          value={branch.studentCount}
        />
      </dl>

      <Link
        href={`/branches/${branch.id}/summary`}
        className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary-50 px-3 py-1.5 text-xs font-medium text-primary-700 transition group-hover:bg-primary-100"
      >
        View summary
        <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" />
      </Link>
    </motion.div>
  );
}

function Stat({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: number | string;
}) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1 text-[10px] uppercase tracking-[0.08em] text-tertiary-foreground">
        {icon}
        <span>{label}</span>
      </dt>
      <dd className="mt-0.5 text-sm font-semibold text-foreground tabular-nums">{value}</dd>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="rounded-xl border border-dashed border-border-soft bg-card px-5 py-8 text-center text-sm text-muted-foreground">
      No active branches yet.
    </div>
  );
}
