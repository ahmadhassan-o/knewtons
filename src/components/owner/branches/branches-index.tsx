// Branches index card grid. Owners cannot enter the branch shell —
// each card now leads to the read-only summary at
// /branches/<id>/summary. The "Add branch" CTA still goes to the
// multi-step wizard at /settings/branches/new.
"use client";
import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Building2,
  Plus,
  ArrowRight,
  ChevronDown,
  Users,
  UsersRound,
  DollarSign,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { formatPKR } from "@/lib/format";
import { Button } from "@/components/ui/button";

export type BranchCard = {
  id: string;
  name: string;
  code: string;
  address: string | null;
  isHeadOffice: boolean;
  isActive: boolean;
  staffCount: number;
  classCount: number;
  studentCount: number;
  thisMonthCollection: number;
};

export function BranchesIndex({
  branches,
  canManage,
}: {
  branches: BranchCard[];
  canManage: boolean;
}) {
  const [showInactive, setShowInactive] = React.useState(false);
  const active = branches.filter((b) => b.isActive);
  const inactive = branches.filter((b) => !b.isActive);

  return (
    <div>
      <header className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Branches
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Read-only summaries for each branch. Branch admins handle the
            day-to-day work inside.
          </p>
        </div>
        {canManage && (
          <Button variant="action" asChild>
            <Link href="/settings/branches/new">
              <Plus className="size-4" /> Add branch
            </Link>
          </Button>
        )}
      </header>

      {active.length === 0 ? (
        <EmptyState canManage={canManage} />
      ) : (
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {active.map((b, i) => (
            <BranchCardItem key={b.id} branch={b} index={i} />
          ))}
        </div>
      )}

      {inactive.length > 0 && (
        <section className="mt-8">
          <button
            type="button"
            onClick={() => setShowInactive((v) => !v)}
            className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition hover:text-primary-700"
          >
            <ChevronDown
              className={cn(
                "size-4 transition-transform",
                showInactive && "rotate-180",
              )}
            />
            {inactive.length} inactive {inactive.length === 1 ? "branch" : "branches"}
          </button>
          {showInactive && (
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {inactive.map((b, i) => (
                <BranchCardItem key={b.id} branch={b} index={i} muted />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function BranchCardItem({
  branch,
  index,
  muted = false,
}: {
  branch: BranchCard;
  index: number;
  muted?: boolean;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, delay: index * 0.04, ease: [0.16, 1, 0.3, 1] }}
      whileHover={{ y: -2 }}
      className={cn(
        "group relative flex flex-col rounded-xl border bg-card p-5 shadow-[0_1px_0_rgba(20,26,16,0.03)] transition-colors",
        muted
          ? "border-border-soft opacity-70 hover:opacity-100"
          : "border-border-soft hover:border-primary-300",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Building2 className="size-4 shrink-0 text-primary-700" />
            <h3 className="truncate text-base font-semibold tracking-tight text-foreground">
              {branch.name}
            </h3>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span className="rounded bg-primary-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-primary-700">
              {branch.code}
            </span>
            {branch.isHeadOffice && (
              <span className="rounded-full bg-accent/20 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.12em] text-accent-foreground">
                Head office
              </span>
            )}
            {!branch.isActive && (
              <span className="rounded-full bg-muted px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                Inactive
              </span>
            )}
          </div>
        </div>
      </div>

      <p className="mt-3 min-h-[2.5rem] text-xs text-muted-foreground line-clamp-2">
        {branch.address ?? "No address on file."}
      </p>

      <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-border-soft pt-3 text-xs">
        <Stat
          icon={<UsersRound className="size-3.5" />}
          label="Students"
          value={branch.studentCount}
        />
        <Stat icon={<Users className="size-3.5" />} label="Staff" value={branch.staffCount} />
        <Stat
          icon={<DollarSign className="size-3.5" />}
          label="This month"
          value={formatPKR(branch.thisMonthCollection, { withPrefix: false })}
        />
      </dl>

      <div className="mt-4 pt-3">
        <Link
          href={`/branches/${branch.id}/summary`}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary-50 px-3 py-2 text-sm font-medium text-primary-700 transition group-hover:bg-primary-100"
        >
          View summary
          <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
        </Link>
      </div>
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
      <dt className="flex items-center gap-1 text-tertiary-foreground">
        {icon}
        <span>{label}</span>
      </dt>
      <dd className="mt-0.5 text-sm font-semibold text-foreground tabular-nums">{value}</dd>
    </div>
  );
}

function EmptyState({ canManage }: { canManage: boolean }) {
  return (
    <div className="mt-8 rounded-xl border border-dashed border-border-soft bg-card px-6 py-14 text-center">
      <Building2 className="mx-auto size-8 text-tertiary-foreground" />
      <h2 className="mt-3 text-base font-semibold text-foreground">
        No branches yet
      </h2>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
        Add your first branch to start managing students, fees, and attendance.
      </p>
      {canManage && (
        <Button variant="action" asChild className="mt-4">
          <Link href="/settings/branches">
            <Plus className="size-4" /> Add branch
          </Link>
        </Button>
      )}
    </div>
  );
}
