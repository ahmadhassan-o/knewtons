// Left nav for the admin shell. Active state is driven by the current path so
// this is a client component. Keep it small — four links and a brand block.
"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/tenants", label: "Tenants" },
  { href: "/admin/plans", label: "Plans" },
  { href: "/admin/features", label: "Features" },
];

export function AdminSidebar() {
  const pathname = usePathname();
  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-slate-200 bg-white">
      <div className="flex items-center gap-2 px-5 py-5">
        <div className="grid h-8 w-8 place-items-center rounded-md bg-indigo-600 text-sm font-semibold text-white">
          K
        </div>
        <div>
          <div className="text-sm font-semibold leading-tight text-slate-900">Knewtons</div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">
            Platform Admin
          </div>
        </div>
      </div>
      <nav className="flex flex-col gap-0.5 px-3 py-2">
        {NAV.map((item) => {
          const active =
            item.href === "/admin"
              ? pathname === "/admin"
              : pathname?.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "rounded-md px-3 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-indigo-50 text-indigo-700"
                  : "text-slate-700 hover:bg-slate-50 hover:text-slate-900",
              )}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
