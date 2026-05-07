// Branch shell sidebar — operational. Same visual language as the owner
// sidebar (white surface, sticky, moss-700 active pill that slides via
// Framer's layoutId trick) but a different `layoutId` so an open mobile
// drawer doesn't cross-animate with the owner shell underneath.
"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import {
  Home,
  Users,
  Briefcase,
  Receipt,
  CalendarCheck,
  GraduationCap,
  MessageSquare,
  BarChart3,
  Settings,
  ScrollText,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/brand/logo";
import {
  hasPermission,
  type Permission,
  type Role,
} from "@/lib/permissions";

type NavItem = {
  /** Suffix appended to /b/<branchId>; e.g. "/dashboard". */
  segment: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: Permission;
};

const PRIMARY_NAV: NavItem[] = [
  { segment: "/dashboard", label: "Dashboard", icon: Home },
  {
    segment: "/students",
    label: "Students",
    icon: Users,
    permission: "view_students",
  },
  {
    segment: "/staff",
    label: "Staff",
    icon: Briefcase,
    permission: "view_students",
  },
  { segment: "/fees", label: "Fees", icon: Receipt, permission: "view_fees" },
  {
    segment: "/attendance",
    label: "Attendance",
    icon: CalendarCheck,
    permission: "view_attendance",
  },
  { segment: "/exams", label: "Exams", icon: GraduationCap, permission: "view_exams" },
  {
    segment: "/communications",
    label: "Communications",
    icon: MessageSquare,
    permission: "manage_communications",
  },
  { segment: "/reports", label: "Reports", icon: BarChart3, permission: "view_reports" },
  // Branch-scoped audit log. Visible to anyone in the branch — gating
  // happens at the page level via gateBranchAccess.
  { segment: "/audit", label: "Audit log", icon: ScrollText },
];

const SECONDARY_NAV: NavItem[] = [
  {
    segment: "/settings",
    label: "Branch settings",
    icon: Settings,
    permission: "manage_branches",
  },
];

function isActive(pathname: string, full: string): boolean {
  if (full.endsWith("/dashboard")) return pathname === full;
  return pathname === full || pathname.startsWith(`${full}/`);
}

export function BranchSidebar({
  institutionName,
  branchName,
  branchId,
  role,
  variant = "desktop",
  onNavigate,
}: {
  institutionName: string;
  branchName: string;
  branchId: string;
  role: Role;
  variant?: "desktop" | "drawer";
  onNavigate?: () => void;
}) {
  const pathname = usePathname() ?? "/";
  const base = `/b/${branchId}`;

  const visiblePrimary = PRIMARY_NAV.filter(
    (item) => !item.permission || hasPermission(role, item.permission),
  );
  const visibleSecondary = SECONDARY_NAV.filter(
    (item) => !item.permission || hasPermission(role, item.permission),
  );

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
        <Logo size="sm" href={`${base}/dashboard`} />
      </div>

      <div className="flex items-start gap-2 border-b border-border-soft px-5 py-3">
        <div className="min-w-0 flex-1">
          <p
            className="truncate text-[11px] uppercase tracking-[0.12em] text-tertiary-foreground"
            title={institutionName}
          >
            {institutionName}
          </p>
          <p
            className="mt-0.5 truncate text-sm font-medium leading-tight text-foreground"
            title={branchName}
          >
            {branchName}
          </p>
          <span className="mt-1 inline-block rounded bg-primary-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.12em] text-primary-700">
            Branch
          </span>
        </div>
      </div>

      <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-3">
        {visiblePrimary.map(({ segment, label, icon: Icon }) => {
          const href = `${base}${segment}`;
          return (
            <NavLink
              key={segment}
              href={href}
              label={label}
              icon={Icon}
              active={isActive(pathname, href)}
              onClick={onNavigate}
            />
          );
        })}
        {visibleSecondary.length > 0 && (
          <div className="mt-auto flex flex-col gap-1 pt-2">
            <div className="my-1 h-px bg-border-soft" />
            {visibleSecondary.map(({ segment, label, icon: Icon }) => {
              const href = `${base}${segment}`;
              return (
                <NavLink
                  key={segment}
                  href={href}
                  label={label}
                  icon={Icon}
                  active={isActive(pathname, href)}
                  onClick={onNavigate}
                />
              );
            })}
          </div>
        )}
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
          layoutId="active-branch-nav"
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
