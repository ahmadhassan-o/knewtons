// Owner shell sidebar — PEMS-style light surface. White background, soft
// section headers ("WORKSPACE", "ACCOUNT"), tinted active state (primary-50
// bg + primary-700 text) plus a 3px brand vertical bar on the active item's
// left edge. Day-to-day operational modules live under the BRANCH shell;
// this sidebar surfaces institution-wide actions only.
//
// HR is treated as an institution-wide non-owner role: Dashboard, Team,
// Settings, Help — but NOT Branches or Subscription, which require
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
  Wallet,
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
  /** Soft tint for the icon container. Tailwind class names kept as full
      literals so the JIT picks them up. */
  iconBg: string;
  iconColor: string;
  permission?: Permission;
};

const WORKSPACE_NAV: NavItem[] = [
  {
    href: "/dashboard",
    label: "Dashboard",
    icon: Home,
    iconBg: "bg-slate-100",
    iconColor: "text-slate-600",
  },
  {
    href: "/dashboard/compare",
    label: "Compare",
    icon: BarChart3,
    iconBg: "bg-cyan-50",
    iconColor: "text-cyan-600",
    permission: "manage_branches",
  },
  {
    href: "/branches",
    label: "Branches",
    icon: GitBranch,
    iconBg: "bg-violet-50",
    iconColor: "text-violet-600",
    permission: "manage_branches",
  },
  {
    href: "/dashboard/fee-templates",
    label: "Fee templates",
    icon: FileText,
    iconBg: "bg-amber-50",
    iconColor: "text-amber-600",
    permission: "manage_fees",
  },
  {
    href: "/dashboard/announcements",
    label: "Announcements",
    icon: Megaphone,
    iconBg: "bg-sky-50",
    iconColor: "text-sky-600",
    permission: "manage_communications",
  },
  {
    href: "/dashboard/accounts",
    label: "Accounts",
    icon: Wallet,
    iconBg: "bg-emerald-50",
    iconColor: "text-emerald-600",
    permission: "manage_branches",
  },
];

const ACCOUNT_NAV: NavItem[] = [
  {
    href: "/settings/team",
    label: "Team",
    icon: Users,
    iconBg: "bg-indigo-50",
    iconColor: "text-indigo-600",
    permission: "manage_team",
  },
  {
    href: "/settings/subscription",
    label: "Subscription",
    icon: CreditCard,
    iconBg: "bg-green-50",
    iconColor: "text-green-600",
    permission: "manage_subscription",
  },
  {
    href: "/dashboard/audit",
    label: "Audit log",
    icon: ScrollText,
    iconBg: "bg-zinc-50",
    iconColor: "text-zinc-600",
    permission: "manage_institution",
  },
];

const SECONDARY_NAV: NavItem[] = [
  {
    href: "/settings",
    label: "Settings",
    icon: Settings,
    iconBg: "bg-gray-100",
    iconColor: "text-gray-600",
  },
  {
    href: "/help",
    label: "Help",
    icon: HelpCircle,
    iconBg: "bg-slate-100",
    iconColor: "text-slate-600",
  },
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
  tenantLogoUrl = null,
}: {
  institutionName: string;
  role: Role;
  variant?: "desktop" | "drawer";
  onNavigate?: () => void;
  tenantLogoUrl?: string | null;
}) {
  const pathname = usePathname() ?? "/";
  // Stable layoutId per sidebar instance — keeps the active pill animation
  // scoped to this sidebar, so the drawer and desktop sidebar don't fight
  // for the same motion node.
  const pillId = React.useId();

  const visibleWorkspace = WORKSPACE_NAV.filter(
    (item) => !item.permission || hasPermission(role, item.permission),
  );
  const visibleAccount = ACCOUNT_NAV.filter(
    (item) => !item.permission || hasPermission(role, item.permission),
  );

  const isOwner = role === "owner";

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
          href="/dashboard"
          imageUrl={tenantLogoUrl}
          imageAlt={institutionName}
        />
      </div>

      <div className="border-b border-gray-100 px-5 py-3">
        <p
          className="truncate text-sm font-semibold leading-tight text-gray-900"
          title={institutionName}
        >
          {institutionName}
        </p>
        <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-gray-500">
          {isOwner ? ROLE_LABELS.owner : ROLE_LABELS[role]}
        </p>
      </div>

      <nav className="flex flex-1 flex-col gap-4 overflow-y-auto px-3 py-4">
        <NavSection title="Workspace" emoji="🏢">
          {visibleWorkspace.map(({ href, label, icon: Icon, iconBg, iconColor }) => (
            <NavLink
              key={href}
              href={href}
              label={label}
              icon={Icon}
              iconBg={iconBg}
              iconColor={iconColor}
              active={isActive(pathname, href)}
              pillId={pillId}
              onClick={onNavigate}
            />
          ))}
        </NavSection>

        {visibleAccount.length > 0 && (
          <NavSection title="Account" emoji="👤">
            {visibleAccount.map(({ href, label, icon: Icon, iconBg, iconColor }) => (
              <NavLink
                key={href}
                href={href}
                label={label}
                icon={Icon}
                iconBg={iconBg}
                iconColor={iconColor}
                active={isActive(pathname, href)}
                pillId={pillId}
                onClick={onNavigate}
              />
            ))}
          </NavSection>
        )}

        <div className="mt-auto flex flex-col gap-0.5 border-t border-gray-100 pt-3">
          {SECONDARY_NAV.map(({ href, label, icon: Icon, iconBg, iconColor }) => (
            <NavLink
              key={href}
              href={href}
              label={label}
              icon={Icon}
              iconBg={iconBg}
              iconColor={iconColor}
              active={isActive(pathname, href)}
              pillId={pillId}
              onClick={onNavigate}
            />
          ))}
        </div>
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
