// Owner shell sidebar. White surface, sticky full-height, role-filtered
// nav items, settings + help anchored at the bottom. The active item gets
// a moss pill that slides between rows via Framer's layoutId trick — same
// pattern the platform-admin sidebar uses, scoped to layoutId
// "active-owner-nav" so the two shells don't collide if both render.
"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import {
  Home,
  Users,
  Receipt,
  CalendarCheck,
  GraduationCap,
  MessageSquare,
  BarChart3,
  Settings,
  HelpCircle,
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
  { href: "/people", label: "People", icon: Users, permission: "view_students" },
  { href: "/fees", label: "Fees & vouchers", icon: Receipt, permission: "view_fees" },
  {
    href: "/attendance",
    label: "Attendance",
    icon: CalendarCheck,
    permission: "view_attendance",
  },
  { href: "/exams", label: "Exams", icon: GraduationCap, permission: "view_exams" },
  {
    href: "/communications",
    label: "Communications",
    icon: MessageSquare,
    permission: "manage_communications",
  },
  { href: "/reports", label: "Reports", icon: BarChart3, permission: "view_reports" },
];

const SECONDARY_NAV: NavItem[] = [
  { href: "/settings", label: "Settings", icon: Settings },
  { href: "/help", label: "Help", icon: HelpCircle },
];

function isActive(pathname: string, href: string): boolean {
  if (href === "/dashboard") return pathname === "/dashboard";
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
  const searchParams = useSearchParams();
  const branchQuery = searchParams?.get("branch");
  const branchSuffix = branchQuery ? `?branch=${encodeURIComponent(branchQuery)}` : "";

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
            href={`${href}${branchSuffix}`}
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
              href={`${href}${branchSuffix}`}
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
