// Top-of-page chrome shared by every Fees sub-tab. Title + subtitle + the
// quick-stats row + tab nav. Renders the active tab's body inline. Setup
// shipped in 9a; vouchers / payments / defaulters / reports land in 9b.
"use client";
import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Receipt, Wallet, AlertTriangle, BarChart3 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { formatPKR } from "@/lib/format";
import { FeesSetup } from "./fees-setup";
import { VouchersTab } from "./vouchers-tab";
import { PaymentsTab } from "./payments-tab";
import { DefaultersTab } from "./defaulters-tab";
import { ReportsTab } from "./reports-tab";

export type FeesTabId =
  | "setup"
  | "vouchers"
  | "payments"
  | "defaulters"
  | "reports";

const TABS: { id: FeesTabId; label: string }[] = [
  { id: "setup", label: "Setup" },
  { id: "vouchers", label: "Vouchers" },
  { id: "payments", label: "Payments" },
  { id: "defaulters", label: "Defaulters" },
  { id: "reports", label: "Reports" },
];

export function FeesShell({
  branchId,
  activeTab,
  canManage,
  canViewReports,
}: {
  branchId: string;
  activeTab: FeesTabId;
  canManage: boolean;
  canViewReports: boolean;
}) {
  // Pull stats for the header. We use a 30-day window for the "today" /
  // "month" + cash/online split so the stats card updates live.
  const today = React.useMemo(() => new Date(), []);
  const thirtyDaysAgo = React.useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d;
  }, []);

  const summaryQuery = trpc.feeReports.collectionSummary.useQuery(
    {
      branchId,
      fromDate: thirtyDaysAgo,
      toDate: today,
    },
    { enabled: canViewReports },
  );
  const defaultersQuery = trpc.feeReports.defaulters.useQuery(
    { branchId },
    { enabled: canViewReports },
  );

  // Today-only collection — derive from daily array if present.
  const todayIso = today.toISOString().slice(0, 10);
  const todayTotal =
    summaryQuery.data?.daily.find((d) => d.day === todayIso)?.total ?? 0;

  return (
    <div>
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
          Fees &amp; vouchers
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage fee structure, generate vouchers, and track payments.
        </p>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat
            label="Today's collection"
            value={formatPKR(todayTotal)}
            icon={<Wallet className="size-4" />}
          />
          <Stat
            label="This month"
            value={formatPKR(summaryQuery.data?.thisMonth ?? 0)}
            icon={<Receipt className="size-4" />}
          />
          <Stat
            label="Cash · Online (30d)"
            value={`${formatPKR(summaryQuery.data?.byCash ?? 0, {
              withPrefix: false,
            })} · ${formatPKR(summaryQuery.data?.byOnline ?? 0, {
              withPrefix: false,
            })}`}
            icon={<BarChart3 className="size-4" />}
          />
          <Stat
            label="Defaulters"
            value={String(defaultersQuery.data?.rows.length ?? 0)}
            icon={<AlertTriangle className="size-4" />}
          />
        </div>

        <nav
          role="tablist"
          aria-label="Fees sections"
          className="-mx-1 mt-5 flex items-end gap-1 overflow-x-auto border-b border-border-soft px-1 print:hidden"
        >
          {TABS.map((t) => {
            const isActive = t.id === activeTab;
            const href =
              t.id === "setup"
                ? `/b/${branchId}/fees`
                : `/b/${branchId}/fees?tab=${t.id}`;
            return (
              <Link
                key={t.id}
                href={href}
                role="tab"
                aria-selected={isActive}
                className={cn(
                  "relative inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-2.5 text-sm transition-colors",
                  isActive
                    ? "font-medium text-primary-700"
                    : "font-medium text-foreground/70 hover:bg-primary-50 hover:text-primary-700",
                )}
              >
                <span className="relative z-10">{t.label}</span>
                {isActive && (
                  <motion.span
                    layoutId="active-fees-tab"
                    aria-hidden
                    className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-primary-700"
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                  />
                )}
              </Link>
            );
          })}
        </nav>
      </header>

      {activeTab === "setup" && (
        <FeesSetup branchId={branchId} canManage={canManage} />
      )}
      {activeTab === "vouchers" && (
        <VouchersTab branchId={branchId} canManage={canManage} />
      )}
      {activeTab === "payments" && (
        <PaymentsTab branchId={branchId} canManage={canManage} />
      )}
      {activeTab === "defaulters" && (
        <DefaultersTab branchId={branchId} canManage={canManage} />
      )}
      {activeTab === "reports" && (
        <ReportsTab branchId={branchId} canViewReports={canViewReports} />
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border-soft bg-card px-4 py-3 shadow-[0_1px_0_rgba(20,26,16,0.03)]">
      <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.1em] text-muted-foreground">
        <span className="text-primary-700">{icon}</span>
        {label}
      </div>
      <p className="mt-1.5 font-heading text-xl font-semibold text-foreground">
        {value}
      </p>
    </div>
  );
}
