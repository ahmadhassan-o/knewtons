// Branch-scoped quick actions. Same visual language as the owner shell's
// QuickActions but every link is prefixed with /b/<branchId>/... so the
// user stays inside the branch shell when they jump to the action page.
import * as React from "react";
import Link from "next/link";
import { UserPlus, Receipt, CalendarCheck, MessageSquare } from "lucide-react";

export function BranchQuickActions({ branchId }: { branchId: string }) {
  const actions = [
    {
      href: `/b/${branchId}/people/students/new`,
      label: "Add student",
      icon: UserPlus,
    },
    { href: `/b/${branchId}/fees/generate`, label: "Generate vouchers", icon: Receipt },
    { href: `/b/${branchId}/attendance`, label: "Mark attendance", icon: CalendarCheck },
    { href: `/b/${branchId}/communications`, label: "Send reminders", icon: MessageSquare },
  ];
  return (
    <section>
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-[0.12em] text-muted-foreground">
        Quick actions
      </h2>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {actions.map(({ href, label, icon: Icon }) => (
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
