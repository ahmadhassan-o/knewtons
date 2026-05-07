// Recent activity card for the branch summary. Mirrors the SummaryCard
// chrome (rounded-2xl, header strip, footer strip, motion-in) but
// renders a vertical timeline of audit-log rows instead of stat
// rows. Click → expand inline JSON details, same pattern as the
// full audit log table.
"use client";
import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { format, formatDistanceToNow } from "date-fns";
import {
  History,
  ChevronDown,
  ChevronUp,
  ChevronRight,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import {
  formatAuditAction,
  AUDIT_ROLE_LABELS,
  prettyJsonOrRaw,
} from "@/lib/audit-format";
import { Skeleton } from "@/components/ui/skeleton";

const RECENT_LIMIT = 10;

export function RecentActivityCard({ branchId }: { branchId: string }) {
  const list = trpc.audit.recentActivityForBranch.useQuery({
    branchId,
    limit: RECENT_LIMIT,
  });
  const [expanded, setExpanded] = React.useState<Set<string>>(new Set());

  function toggle(id: string) {
    setExpanded((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      className="flex flex-col rounded-2xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]"
    >
      <header className="flex items-center gap-2 border-b border-border-soft px-5 py-3">
        <span className="text-primary-700">
          <History className="size-5" />
        </span>
        <h2 className="text-sm font-semibold text-foreground">
          Recent activity
        </h2>
      </header>

      <div className="flex flex-1 flex-col gap-1 px-2 py-2">
        {list.isLoading ? (
          <LoadingRows />
        ) : !list.data || list.data.length === 0 ? (
          <EmptyState />
        ) : (
          <ul className="grid">
            {list.data.map((row) => {
              const isExpanded = expanded.has(row.id);
              return (
                <li
                  key={row.id}
                  className={cn(
                    "rounded-lg px-3 py-2 transition",
                    row.detailsJson
                      ? "cursor-pointer hover:bg-primary-50/40"
                      : "",
                  )}
                  onClick={() => row.detailsJson && toggle(row.id)}
                >
                  <div className="flex items-start gap-2 text-xs">
                    <span
                      className="mt-0.5 inline-flex w-[68px] shrink-0 text-tertiary-foreground"
                      title={format(row.createdAt, "PPpp")}
                    >
                      {formatDistanceToNow(row.createdAt, {
                        addSuffix: false,
                      })}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-foreground">
                        <span className="font-semibold">
                          {formatAuditAction(row.action)}
                        </span>
                        {row.entityLabel && (
                          <span className="text-muted-foreground">
                            {" — "}
                            <span className="text-foreground">
                              {row.entityLabel}
                            </span>
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                        {row.userName ?? row.userEmail ?? "System"}
                        {row.userRole && (
                          <span className="ml-1 rounded-full bg-background-subtle px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                            {AUDIT_ROLE_LABELS[row.userRole] ?? row.userRole}
                          </span>
                        )}
                      </p>
                    </div>
                    {row.detailsJson && (
                      <span className="mt-0.5 text-tertiary-foreground">
                        {isExpanded ? (
                          <ChevronUp className="size-3.5" />
                        ) : (
                          <ChevronDown className="size-3.5" />
                        )}
                      </span>
                    )}
                  </div>
                  {isExpanded && row.detailsJson && (
                    <pre className="mt-2 overflow-x-auto whitespace-pre-wrap rounded bg-background-subtle p-2 text-[10px] text-foreground">
                      {prettyJsonOrRaw(row.detailsJson)}
                    </pre>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <footer className="border-t border-border-soft bg-background-subtle/40 px-5 py-2 text-[11px] uppercase tracking-[0.1em]">
        <Link
          href={`/branches/${branchId}/audit`}
          className="inline-flex items-center gap-1 text-muted-foreground transition hover:text-primary-700"
        >
          View full audit log
          <ChevronRight className="size-3" />
        </Link>
      </footer>
    </motion.section>
  );
}

function LoadingRows() {
  return (
    <div className="grid gap-2 px-3 py-1">
      <Skeleton className="h-9 rounded" />
      <Skeleton className="h-9 rounded" />
      <Skeleton className="h-9 rounded" />
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center gap-2 px-3 py-8 text-center">
      <span className="grid size-9 place-items-center rounded-full bg-background-subtle text-tertiary-foreground">
        <History className="size-4" />
      </span>
      <p className="text-xs text-muted-foreground">No activity yet.</p>
    </div>
  );
}
