// Sub-tab strip shared across the accounts surfaces (Expenses / Salaries).
// Plain Link-based tabs — the page-server gate decides which surface
// renders, so we don't need client state.
"use client";
import Link from "next/link";
import { Receipt, Users } from "lucide-react";
import { cn } from "@/lib/utils";

export function AccountsTabs({
  branchId,
  active,
}: {
  branchId: string;
  active: "expenses" | "salaries";
}) {
  const tabs = [
    {
      key: "expenses" as const,
      label: "Expenses",
      icon: Receipt,
      href: `/b/${branchId}/accounts/expenses`,
    },
    {
      key: "salaries" as const,
      label: "Salaries",
      icon: Users,
      href: `/b/${branchId}/accounts/salaries`,
    },
  ];
  return (
    <nav
      role="tablist"
      aria-label="Accounts sections"
      className="flex flex-wrap gap-1 border-b border-border-soft"
    >
      {tabs.map((t) => {
        const Icon = t.icon;
        const isActive = t.key === active;
        return (
          <Link
            key={t.key}
            href={t.href}
            role="tab"
            aria-selected={isActive}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-t-md px-3 py-2 text-sm font-medium transition-colors",
              isActive
                ? "border-b-2 border-primary-600 text-primary-700"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="size-4" />
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
