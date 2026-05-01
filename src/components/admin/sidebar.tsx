// Left nav for the admin shell. Active state is driven by the current path so
// this is a client component. Uses the brand Logo component and indigo nav
// styling: active rows get a 4px indigo left border + indigo-50 tint.
"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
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
    <aside className="flex w-60 shrink-0 flex-col border-r border-border bg-background">
      <div className="flex h-16 items-center border-b border-border px-5">
        <Logo size="md" href="/admin" />
      </div>
      <div className="px-5 py-3">
        <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary-700">
          Platform Admin
        </span>
      </div>
      <nav className="flex flex-col gap-0.5 px-3 py-2">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active =
            href === "/admin" ? pathname === "/admin" : pathname?.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "relative flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-primary-50 text-primary-700"
                  : "text-slate-700 hover:bg-primary-50 hover:text-primary-700",
              )}
            >
              {active && (
                <span
                  aria-hidden
                  className="absolute inset-y-1 left-0 w-1 rounded-r bg-primary-600"
                />
              )}
              <Icon className={cn("size-4", active ? "text-primary-700" : "text-slate-500")} />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
