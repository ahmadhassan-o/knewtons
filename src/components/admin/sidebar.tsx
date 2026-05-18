// Admin sidebar — PEMS-style light surface. White background, soft section
// header, tinted active state (primary-50 bg + primary-700 text) with a 3px
// brand vertical bar on the active item's left edge.
"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import {
  LayoutDashboard,
  Building2,
  Layers,
  Sparkles,
  MessageSquare,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/brand/logo";

type NavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  /** Soft tint for the icon container — kept as full literal Tailwind
      classes so the JIT picks them up. */
  iconBg: string;
  iconColor: string;
  /**
   * When set, renders a small red badge with the value next to the
   * label. Hidden when 0 or undefined.
   */
  badge?: number;
};

export function AdminSidebar({
  feedbackNewCount = 0,
}: {
  feedbackNewCount?: number;
}) {
  const pathname = usePathname();
  const pillId = React.useId();
  const NAV: NavItem[] = [
    {
      href: "/admin",
      label: "Dashboard",
      icon: LayoutDashboard,
      iconBg: "bg-slate-100",
      iconColor: "text-slate-600",
    },
    {
      href: "/admin/tenants",
      label: "Tenants",
      icon: Building2,
      iconBg: "bg-blue-50",
      iconColor: "text-blue-600",
    },
    {
      href: "/admin/feedback",
      label: "Feedback",
      icon: MessageSquare,
      iconBg: "bg-rose-50",
      iconColor: "text-rose-600",
      badge: feedbackNewCount,
    },
    {
      href: "/admin/plans",
      label: "Plans",
      icon: Layers,
      iconBg: "bg-amber-50",
      iconColor: "text-amber-600",
    },
    {
      href: "/admin/features",
      label: "Features",
      icon: Sparkles,
      iconBg: "bg-purple-50",
      iconColor: "text-purple-600",
    },
  ];
  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-gray-100 bg-white text-gray-700">
      <div className="flex h-16 items-center border-b border-gray-100 px-5">
        <Logo size="sm" href="/admin" />
      </div>
      <div className="border-b border-gray-100 px-5 py-3">
        <p className="text-sm font-semibold leading-tight text-gray-900">
          Control panel
        </p>
        <span className="mt-1 inline-flex items-center rounded-full bg-primary-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-primary-700 ring-1 ring-inset ring-primary-200">
          Platform admin
        </span>
      </div>
      <nav className="flex flex-1 flex-col gap-0.5 px-3 py-4">
        <p className="flex items-center gap-1.5 px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-gray-500">
          <span aria-hidden className="text-sm leading-none">
            🛡️
          </span>
          Admin
        </p>
        {NAV.map(({ href, label, icon: Icon, iconBg, iconColor, badge }) => {
          const active =
            href === "/admin" ? pathname === "/admin" : pathname?.startsWith(href) ?? false;
          const showBadge = !active && typeof badge === "number" && badge > 0;
          return (
            <motion.div
              key={href}
              whileTap={{ scale: 0.98 }}
              whileHover={active ? undefined : { scale: 1.01 }}
              transition={{ type: "spring", stiffness: 400, damping: 28 }}
              className="relative"
            >
              <Link
                href={href}
                className={cn(
                  "group/nav relative flex items-center gap-2.5 rounded-lg px-2 py-2 text-sm font-medium transition-colors duration-150",
                  active
                    ? "text-primary-700"
                    : "text-gray-700 hover:bg-gray-50",
                )}
              >
                {active && (
                  <>
                    <motion.span
                      layoutId={`sidebar-pill-${pillId}`}
                      aria-hidden
                      className="absolute inset-0 rounded-lg bg-primary-50"
                      transition={{ type: "spring", stiffness: 380, damping: 32 }}
                    />
                    <motion.span
                      layoutId={`sidebar-bar-${pillId}`}
                      aria-hidden
                      className="absolute inset-y-1.5 left-0 w-[3px] rounded-r bg-primary-500"
                      transition={{ type: "spring", stiffness: 380, damping: 32 }}
                    />
                  </>
                )}
                <span
                  className={cn(
                    "relative inline-flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors duration-150",
                    active ? "bg-transparent" : iconBg,
                  )}
                >
                  <Icon
                    className={cn(
                      "size-4 transition-colors duration-150",
                      active ? "text-primary-600" : iconColor,
                    )}
                  />
                </span>
                <span className="relative flex-1 truncate">{label}</span>
                {showBadge && (
                  <span
                    className="relative inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 text-[11px] font-semibold tabular-nums text-white"
                    aria-label={`${badge} new`}
                  >
                    {badge! > 99 ? "99+" : badge}
                  </span>
                )}
              </Link>
            </motion.div>
          );
        })}
      </nav>
    </aside>
  );
}
