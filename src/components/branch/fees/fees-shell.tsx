// Top-of-page chrome shared by every Fees sub-tab. Title + subtitle + the
// quick-stats row (placeholder zeros until 9b ships voucher data) + tab
// nav. Renders the active tab's body inline. Setup is the only live tab
// in 9a; the others render a ComingSoon block.
"use client";
import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Receipt, Wallet, AlertTriangle, BarChart3 } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatPKR } from "@/lib/format";
import { FeesSetup } from "./fees-setup";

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
}: {
  branchId: string;
  activeTab: FeesTabId;
  canManage: boolean;
}) {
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
            value={formatPKR(0)}
            icon={<Wallet className="size-4" />}
          />
          <Stat
            label="This month"
            value={formatPKR(0)}
            icon={<Receipt className="size-4" />}
          />
          <Stat
            label="Pending"
            value={formatPKR(0)}
            icon={<BarChart3 className="size-4" />}
          />
          <Stat
            label="Defaulters"
            value="0"
            icon={<AlertTriangle className="size-4" />}
          />
        </div>

        <nav
          role="tablist"
          aria-label="Fees sections"
          className="-mx-1 mt-5 flex items-end gap-1 overflow-x-auto border-b border-border-soft px-1"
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
      {activeTab !== "setup" && <ComingInNextPrompt label={activeTab} />}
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

function ComingInNextPrompt({ label }: { label: FeesTabId }) {
  const titles: Record<FeesTabId, string> = {
    setup: "Setup",
    vouchers: "Vouchers",
    payments: "Payments",
    defaulters: "Defaulters",
    reports: "Reports",
  };
  return (
    <div className="mt-2 rounded-2xl border border-dashed border-border-soft bg-card px-6 py-14 text-center">
      <div className="mx-auto grid size-14 place-items-center rounded-full bg-primary-100 text-primary-700">
        <Receipt className="size-6" />
      </div>
      <h2 className="mt-4 text-base font-semibold text-foreground">
        {titles[label]}
      </h2>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
        Voucher generation, payments, defaulter tracking, and reports land in
        the next prompt (9b).
      </p>
      <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-primary-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-primary-700">
        Coming in 9b
      </span>
    </div>
  );
}
