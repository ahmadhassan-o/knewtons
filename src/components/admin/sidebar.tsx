// Admin sidebar. White surface (sits distinct from the cream main area).
// Active nav item highlights with a moss pill that uses Framer's layoutId
// trick — the moss block slides between items as the route changes, instead
// of fading in/out on each one.
"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { LayoutDashboard, Building2, Layers, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/brand/logo";

const NAV = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/tenants", label: "Tenants", icon: Building2 },
  { href: "/admin/plans", label: "Plans", icon: Layers },
  { href: "/admin/features", label: "Features", icon: Sparkles },
];

export function AdminSidebar() {
  const pathname = usePathname();
  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-border-soft bg-card">
      <div className="flex h-16 items-center border-b border-border-soft px-5">
        <Logo size="md" href="/admin" />
      </div>
      <div className="px-4 pt-4">
        <span className="rounded-full bg-primary-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.16em] text-primary-700">
          Platform Admin
        </span>
      </div>
      <nav className="flex flex-col gap-1 px-3 py-3">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active =
            href === "/admin" ? pathname === "/admin" : pathname?.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium",
                active
                  ? "text-primary-foreground"
                  : "text-foreground-soft hover:bg-primary-50 hover:text-primary-700",
              )}
            >
              {active && (
                <motion.span
                  layoutId="active-nav"
                  aria-hidden
                  className="absolute inset-0 rounded-lg bg-primary-600"
                  transition={{ type: "spring", stiffness: 380, damping: 32 }}
                />
              )}
              {active && (
                <span
                  aria-hidden
                  className="absolute inset-y-1.5 left-0 z-10 w-1 rounded-r bg-primary-800"
                />
              )}
              <span className="relative z-10 inline-flex items-center gap-2.5">
                <Icon className="size-4" />
                {label}
              </span>
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
