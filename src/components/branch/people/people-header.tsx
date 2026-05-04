// Top-of-page chrome shared by /people/{students,staff,inquiries}. Title +
// subtitle + tab nav with count badges. The active underline slides via
// Framer's layoutId trick — same pattern the settings tabs use, scoped
// to "active-people-tab" so the two indicators don't collide.
"use client";
import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

export type PeopleTabId = "students" | "staff" | "inquiries";

type Tab = {
  id: PeopleTabId;
  href: string;
  label: string;
  count: number | null;
};

export function PeopleHeader({
  branchId,
  active,
  studentsCount,
  staffCount,
  inquiriesCount,
}: {
  branchId: string;
  active: PeopleTabId;
  studentsCount: number | null;
  staffCount: number | null;
  inquiriesCount: number | null;
}) {
  const base = `/b/${branchId}/people`;
  const tabs: Tab[] = [
    { id: "students", href: `${base}/students`, label: "Students", count: studentsCount },
    { id: "staff", href: `${base}/staff`, label: "Staff", count: staffCount },
    {
      id: "inquiries",
      href: `${base}/inquiries`,
      label: "Inquiries",
      count: inquiriesCount,
    },
  ];

  return (
    <header className="mb-6">
      <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
        People
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Manage students, parents, and staff.
      </p>
      <nav
        role="tablist"
        aria-label="People sections"
        className="-mx-1 mt-5 flex items-end gap-1 overflow-x-auto border-b border-border-soft px-1"
      >
        {tabs.map((t) => {
          const isActive = t.id === active;
          return (
            <Link
              key={t.id}
              href={t.href}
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
              {t.count != null && (
                <span
                  className={cn(
                    "relative z-10 inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums",
                    isActive
                      ? "bg-primary-100 text-primary-700"
                      : "bg-background-subtle text-muted-foreground",
                  )}
                >
                  {t.count}
                </span>
              )}
              {isActive && (
                <motion.span
                  layoutId="active-people-tab"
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
  );
}
