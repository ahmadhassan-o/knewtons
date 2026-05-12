// Admin sidebar — PEMS-style light surface. White background, soft section
// header, tinted active state (primary-50 bg + primary-700 text) with a 3px
// brand vertical bar on the active item's left edge.
"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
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
        <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-gray-500">
          Admin
        </p>
        {NAV.map(({ href, label, icon: Icon, badge }) => {
          const active =
            href === "/admin" ? pathname === "/admin" : pathname?.startsWith(href);
          const showBadge = !active && typeof badge === "number" && badge > 0;
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-primary-50 text-primary-700"
                  : "text-gray-700 hover:bg-gray-50",
              )}
            >
              {active && (
                <span
                  aria-hidden
                  className="absolute inset-y-1.5 left-0 w-[3px] rounded-r bg-primary-500"
                />
              )}
              <Icon
                className={cn(
                  "size-4 shrink-0",
                  active ? "text-primary-600" : "text-gray-400",
                )}
              />
              <span className="flex-1 truncate">{label}</span>
              {showBadge && (
                <span
                  className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 text-[11px] font-semibold tabular-nums text-white"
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
