// Horizontal tab nav for the settings shell. The active underline slides
// between tabs via Framer's layoutId trick — same pattern the sidebar
// uses, scoped to "active-settings-tab" so the two indicators don't
// collide if both render in the same view.
"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

export type SettingsTab = {
  href: string;
  label: string;
};

export function SettingsTabs({ tabs }: { tabs: SettingsTab[] }) {
  const pathname = usePathname() ?? "/";
  return (
    <nav
      role="tablist"
      aria-label="Settings sections"
      className="-mx-1 flex items-end gap-1 overflow-x-auto border-b border-border-soft px-1"
    >
      {tabs.map(({ href, label }) => {
        const active =
          href === "/settings"
            ? pathname === "/settings"
            : pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            role="tab"
            aria-selected={active}
            className={cn(
              "relative whitespace-nowrap rounded-md px-3 py-2.5 text-sm transition-colors",
              active
                ? "font-medium text-primary-700"
                : "font-medium text-foreground/70 hover:bg-primary-50 hover:text-primary-700",
            )}
          >
            <span className="relative z-10">{label}</span>
            {active && (
              <motion.span
                layoutId="active-settings-tab"
                aria-hidden
                className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-primary-700"
                transition={{ type: "spring", stiffness: 380, damping: 32 }}
              />
            )}
          </Link>
        );
      })}
    </nav>
  );
}
