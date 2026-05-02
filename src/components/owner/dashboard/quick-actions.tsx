// Four big buttons under the metric cards. Each one drops the owner into
// the relevant module; today they all land on a ComingSoon placeholder
// because the modules themselves haven't shipped — but the wiring is real,
// so when fees / people / etc go live no further work is needed here.
import * as React from "react";
import Link from "next/link";
import { UserPlus, Receipt, CalendarCheck, MessageSquare } from "lucide-react";

const ACTIONS = [
  { href: "/people/new", label: "Add student", icon: UserPlus },
  { href: "/fees/generate", label: "Generate vouchers", icon: Receipt },
  { href: "/attendance", label: "Mark attendance", icon: CalendarCheck },
  { href: "/communications", label: "Send reminders", icon: MessageSquare },
];

export function QuickActions() {
  return (
    <section>
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-[0.12em] text-muted-foreground">
        Quick actions
      </h2>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {ACTIONS.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className="group flex h-[88px] flex-col items-center justify-center gap-2 rounded-xl border border-border-soft bg-card text-center text-sm font-medium text-foreground shadow-[0_1px_0_rgba(20,26,16,0.03)] transition hover:-translate-y-0.5 hover:border-primary-200 hover:bg-primary-50/40 hover:text-primary-700"
          >
            <Icon className="size-5 text-primary-600 transition-transform group-hover:scale-110" />
            {label}
          </Link>
        ))}
      </div>
    </section>
  );
}
