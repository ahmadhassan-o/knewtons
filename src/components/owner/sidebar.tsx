// Owner shell sidebar — institution-wide oversight only. Day-to-day
// operational modules (students, fees, attendance, exams, comms, reports)
// live under the BRANCH shell at /b/<branchId>/...; this sidebar surfaces
// the things an owner manages across branches: dashboard, the branches
// index, team, subscription, settings, help.
//
// HR is treated as an institution-wide non-owner role. They see Dashboard,
// Team, Settings, Help — but NOT Branches or Subscription, which require
// manage_branches / manage_subscription respectively.
"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import {
  Home,
  GitBranch,
  Users,
  CreditCard,
  Settings,
  HelpCircle,
  BarChart3,
  FileText,
  Megaphone,
  ScrollText,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/brand/logo";
import {
  hasPermission,
  ROLE_LABELS,
  type Permission,
  type Role,
} from "@/lib/permissions";

type NavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: Permission;
};

const PRIMARY_NAV: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: Home },
  {
    href: "/dashboard/compare",
    label: "Compare",
    icon: BarChart3,
    permission: "manage_branches",
  },
  { href: "/branches", label: "Branches", icon: GitBranch, permission: "manage_branches" },
  {
    href: "/dashboard/fee-templates",
    label: "Fee templates",
    icon: FileText,
    permission: "manage_fees",
  },
  {
    href: "/dashboard/announcements",
    label: "Announcements",
    icon: Megaphone,
    permission: "manage_communications",
  },
  { href: "/settings/team", label: "Team", icon: Users, permission: "manage_team" },
  {
    href: "/settings/subscription",
    label: "Subscription",
    icon: CreditCard,
    permission: "manage_subscription",
  },
  {
    href: "/dashboard/audit",
    label: "Audit log",
    icon: ScrollText,
    permission: "manage_institution",
  },
];

const SECONDARY_NAV: NavItem[] = [
  { href: "/settings", label: "Settings", icon: Settings },
  { href: "/help", label: "Help", icon: HelpCircle },
];

function isActive(pathname: string, href: string): boolean {
  // /dashboard should only light up on the exact path, otherwise
  // /dashboard/compare would activate both items.
  if (href === "/dashboard") return pathname === "/dashboard";
  // /settings should not light up when the user is deep in a sub-page that
  // also matches another nav item (e.g. /settings/team — Team should win).
  if (href === "/settings") return pathname === "/settings";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function OwnerSidebar({
  institutionName,
  role,
  /** When true, render compact (icons-only) mode. The mobile drawer reuses
      the same component but always at full width. */
  variant = "desktop",
  onNavigate,
}: {
  institutionName: string;
  role: Role;
  variant?: "desktop" | "drawer";
  onNavigate?: () => void;
}) {
  const pathname = usePathname() ?? "/";

  const visiblePrimary = PRIMARY_NAV.filter(
    (item) => !item.permission || hasPermission(role, item.permission),
  );

  const isOwner = role === "owner";

  return (
    <aside
      className={cn(
        "flex shrink-0 flex-col border-r border-border-soft bg-card",
        variant === "desktop"
          ? "sticky top-0 hidden h-screen w-[220px] md:flex"
          : "h-full w-full",
      )}
    >
      <div className="flex h-14 items-center border-b border-border-soft px-5">
        <Logo size="sm" href="/dashboard" />
      </div>

      <div className="flex items-center gap-2 border-b border-border-soft px-5 py-3">
        <div className="min-w-0 flex-1">
          <p
            className="truncate text-sm font-semibold leading-tight text-foreground"
            title={institutionName}
          >
            {institutionName}
          </p>
          <p className="mt-0.5 text-[11px] uppercase tracking-[0.12em] text-tertiary-foreground">
            {isOwner ? (
              <span className="font-bold text-primary-700">Owner</span>
            ) : (
              ROLE_LABELS[role]
            )}
          </p>
        </div>
      </div>

      <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-3">
        {visiblePrimary.map(({ href, label, icon: Icon }) => (
          <NavLink
            key={href}
            href={href}
            label={label}
            icon={Icon}
            active={isActive(pathname, href)}
            onClick={onNavigate}
          />
        ))}
        <div className="mt-auto flex flex-col gap-1 pt-2">
          {SECONDARY_NAV.map(({ href, label, icon: Icon }) => (
            <NavLink
              key={href}
              href={href}
              label={label}
              icon={Icon}
              active={isActive(pathname, href)}
              onClick={onNavigate}
            />
          ))}
        </div>
      </nav>
    </aside>
  );
}

function NavLink({
  href,
  label,
  icon: Icon,
  active,
  onClick,
}: {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  active: boolean;
  onClick?: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      className={cn(
        "relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
        active
          ? "text-primary-foreground"
          : "text-foreground/80 hover:bg-primary-50 hover:text-primary-700",
      )}
    >
      {active && (
        <motion.span
          layoutId="active-owner-nav"
          aria-hidden
          className="absolute inset-0 rounded-lg bg-primary-700"
          transition={{ type: "spring", stiffness: 380, damping: 32 }}
        />
      )}
      <span className="relative z-10 inline-flex items-center gap-2.5">
        <Icon className="size-4" />
        {label}
      </span>
    </Link>
  );
}
