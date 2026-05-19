// Branch shell sidebar — PEMS-style light surface. Same visual language as
// the owner sidebar (white bg, soft tinted active state, brand-500 vertical
// bar on the active item), scoped to the branch path.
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
  School,
  MessageSquare,
  BarChart3,
  Settings,
  ScrollText,
  ClipboardCheck,
  Wallet,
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
  /** Soft tint for the icon container — kept as full literal Tailwind
      classes so the JIT picks them up. */
  iconBg: string;
  iconColor: string;
  permission?: Permission;
};

const OPERATIONS_NAV: NavItem[] = [
  {
    segment: "/dashboard",
    label: "Dashboard",
    icon: Home,
    iconBg: "bg-slate-100",
    iconColor: "text-slate-600",
  },
  {
    segment: "/students",
    label: "Students",
    icon: Users,
    iconBg: "bg-blue-50",
    iconColor: "text-blue-600",
    permission: "view_students",
  },
  {
    segment: "/staff",
    label: "Staff",
    icon: Briefcase,
    iconBg: "bg-indigo-50",
    iconColor: "text-indigo-600",
    permission: "view_students",
  },
  {
    segment: "/settings/classes",
    label: "Classes",
    icon: School,
    iconBg: "bg-emerald-50",
    iconColor: "text-emerald-600",
    permission: "manage_students",
  },
  {
    segment: "/fees",
    label: "Fees",
    icon: Receipt,
    iconBg: "bg-amber-50",
    iconColor: "text-amber-600",
    permission: "view_fees",
  },
  {
    segment: "/attendance",
    label: "Attendance",
    icon: CalendarCheck,
    iconBg: "bg-teal-50",
    iconColor: "text-teal-600",
    permission: "view_attendance",
  },
  {
    segment: "/exams",
    label: "Exams",
    icon: GraduationCap,
    iconBg: "bg-rose-50",
    iconColor: "text-rose-600",
    permission: "view_exams",
  },
  {
    segment: "/tests",
    label: "Tests",
    icon: ClipboardCheck,
    iconBg: "bg-purple-50",
    iconColor: "text-purple-600",
    permission: "manage_students",
  },
  {
    segment: "/accounts",
    label: "Accounts",
    icon: Wallet,
    iconBg: "bg-emerald-50",
    iconColor: "text-emerald-600",
    permission: "view_fees",
  },
];

const COMMS_NAV: NavItem[] = [
  {
    segment: "/communications",
    label: "Communications",
    icon: MessageSquare,
    iconBg: "bg-sky-50",
    iconColor: "text-sky-600",
    permission: "manage_communications",
  },
  {
    segment: "/reports",
    label: "Reports",
    icon: BarChart3,
    iconBg: "bg-slate-50",
    iconColor: "text-slate-600",
    permission: "view_reports",
  },
  // Branch-scoped audit log. Visible to anyone in the branch — gating
  // happens at the page level via gateBranchAccess.
  {
    segment: "/audit",
    label: "Audit log",
    icon: ScrollText,
    iconBg: "bg-zinc-50",
    iconColor: "text-zinc-600",
  },
];

const SECONDARY_NAV: NavItem[] = [
  {
    // Visible to anyone who can manage_students — that's the same gate
    // the only active sub-page (settings/classes) uses, and it covers
    // owners + HR + branch admins + receptionists. The bare /settings
    // page is still a coming-soon stub; this just stops the link from
    // hiding for branch admins.
    segment: "/settings",
    label: "Branch settings",
    icon: Settings,
    iconBg: "bg-gray-100",
    iconColor: "text-gray-600",
    permission: "manage_students",
  },
];

function isActive(pathname: string, full: string): boolean {
  if (full.endsWith("/dashboard")) return pathname === full;
  // Branch settings root is a deep-link entry — anything under
  // /settings/* (e.g. /settings/classes) belongs to the matching
  // top-level item (Classes), not to "Branch settings" itself.
  if (full.endsWith("/settings")) return pathname === full;
  return pathname === full || pathname.startsWith(`${full}/`);
}

export function BranchSidebar({
  institutionName,
  branchName,
  branchId,
  role,
  variant = "desktop",
  onNavigate,
  tenantLogoUrl = null,
}: {
  institutionName: string;
  branchName: string;
  branchId: string;
  role: Role;
  variant?: "desktop" | "drawer";
  onNavigate?: () => void;
  tenantLogoUrl?: string | null;
}) {
  const pathname = usePathname() ?? "/";
  const base = `/b/${branchId}`;
  const pillId = React.useId();

  const visibleOps = OPERATIONS_NAV.filter(
    (item) => !item.permission || hasPermission(role, item.permission),
  );
  const visibleComms = COMMS_NAV.filter(
    (item) => !item.permission || hasPermission(role, item.permission),
  );
  const visibleSecondary = SECONDARY_NAV.filter(
    (item) => !item.permission || hasPermission(role, item.permission),
  );

  return (
    <aside
      className={cn(
        "flex shrink-0 flex-col border-r border-gray-100 bg-white text-gray-700",
        variant === "desktop"
          ? "sticky top-0 hidden h-screen w-[240px] md:flex"
          : "h-full w-full",
      )}
    >
      <div className="flex h-16 items-center border-b border-gray-100 px-5">
        <Logo
          size="sm"
          href={`${base}/dashboard`}
          imageUrl={tenantLogoUrl}
          imageAlt={institutionName}
        />
      </div>

      <div className="border-b border-gray-100 px-5 py-3">
        <p
          className="truncate text-[10px] font-semibold uppercase tracking-[0.14em] text-gray-500"
          title={institutionName}
        >
          {institutionName}
        </p>
        <div className="mt-0.5 flex items-center gap-1.5">
          <p
            className="truncate text-sm font-semibold leading-tight text-gray-900"
            title={branchName}
          >
            {branchName}
          </p>
          <span className="inline-flex shrink-0 items-center rounded-full bg-primary-50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.12em] text-primary-700 ring-1 ring-inset ring-primary-200">
            Branch
          </span>
        </div>
      </div>

      <nav className="flex flex-1 flex-col gap-4 overflow-y-auto px-3 py-4">
        <NavSection title="Operations" emoji="📋">
          {visibleOps.map(({ segment, label, icon: Icon, iconBg, iconColor }) => {
            const href = `${base}${segment}`;
            return (
              <NavLink
                key={segment}
                href={href}
                label={label}
                icon={Icon}
                iconBg={iconBg}
                iconColor={iconColor}
                active={isActive(pathname, href)}
                pillId={pillId}
                onClick={onNavigate}
              />
            );
          })}
        </NavSection>

        {visibleComms.length > 0 && (
          <NavSection title="Outreach" emoji="📢">
            {visibleComms.map(({ segment, label, icon: Icon, iconBg, iconColor }) => {
              const href = `${base}${segment}`;
              return (
                <NavLink
                  key={segment}
                  href={href}
                  label={label}
                  icon={Icon}
                  iconBg={iconBg}
                  iconColor={iconColor}
                  active={isActive(pathname, href)}
                  pillId={pillId}
                  onClick={onNavigate}
                />
              );
            })}
          </NavSection>
        )}

        {visibleSecondary.length > 0 && (
          <div className="mt-auto flex flex-col gap-0.5 border-t border-gray-100 pt-3">
            {visibleSecondary.map(({ segment, label, icon: Icon, iconBg, iconColor }) => {
              const href = `${base}${segment}`;
              return (
                <NavLink
                  key={segment}
                  href={href}
                  label={label}
                  icon={Icon}
                  iconBg={iconBg}
                  iconColor={iconColor}
                  active={isActive(pathname, href)}
                  pillId={pillId}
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

function NavSection({
  title,
  emoji,
  children,
}: {
  title: string;
  emoji?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <p className="flex items-center gap-1.5 px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-gray-500">
        {emoji && (
          <span aria-hidden className="text-sm leading-none">
            {emoji}
          </span>
        )}
        {title}
      </p>
      {children}
    </div>
  );
}

function NavLink({
  href,
  label,
  icon: Icon,
  iconBg,
  iconColor,
  active,
  pillId,
  onClick,
}: {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  iconBg: string;
  iconColor: string;
  active: boolean;
  pillId: string;
  onClick?: () => void;
}) {
  return (
    <motion.div
      whileTap={{ scale: 0.98 }}
      whileHover={active ? undefined : { scale: 1.01 }}
      transition={{ type: "spring", stiffness: 400, damping: 28 }}
      className="relative"
    >
      <Link
        href={href}
        onClick={onClick}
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
        <span className="relative truncate">{label}</span>
      </Link>
    </motion.div>
  );
}
