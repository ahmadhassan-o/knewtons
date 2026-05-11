// Admin sidebar. Deep indigo surface (sits distinct from the canvas main).
// Active nav item highlights with a brand-500 pill that uses Framer's
// layoutId trick — the block slides between items as the route changes,
// instead of fading in/out on each one.
"use client";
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
  const NAV: NavItem[] = [
    { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
    { href: "/admin/tenants", label: "Tenants", icon: Building2 },
    {
      href: "/admin/feedback",
      label: "Feedback",
      icon: MessageSquare,
      badge: feedbackNewCount,
    },
    { href: "/admin/plans", label: "Plans", icon: Layers },
    { href: "/admin/features", label: "Features", icon: Sparkles },
  ];
  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-primary-800 bg-primary-900 text-white">
      <div className="flex h-16 items-center border-b border-primary-800 px-5">
        <Logo size="md" href="/admin" inverse />
      </div>
      <div className="px-4 pt-4">
        <span className="rounded-full bg-primary-700 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.16em] text-white">
          Platform Admin
        </span>
      </div>
      <nav className="flex flex-col gap-1 px-3 py-3">
        {NAV.map(({ href, label, icon: Icon, badge }) => {
          const active =
            href === "/admin" ? pathname === "/admin" : pathname?.startsWith(href);
          const showBadge = !active && typeof badge === "number" && badge > 0;
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium",
                active
                  ? "text-white"
                  : "text-white/75 hover:bg-primary-800 hover:text-white",
              )}
            >
              {active && (
                <motion.span
                  layoutId="active-nav"
                  aria-hidden
                  className="absolute inset-0 rounded-lg bg-primary-500"
                  transition={{ type: "spring", stiffness: 380, damping: 32 }}
                />
              )}
              {active && (
                <span
                  aria-hidden
                  className="absolute inset-y-1.5 left-0 z-10 w-1 rounded-r bg-accent"
                />
              )}
              <span className="relative z-10 inline-flex flex-1 items-center gap-2.5">
                <Icon className="size-4" />
                {label}
              </span>
              {showBadge && (
                <span
                  className="relative z-10 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1.5 text-[11px] font-semibold tabular-nums text-white"
                  aria-label={`${badge} new`}
                >
                  {badge! > 99 ? "99+" : badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
