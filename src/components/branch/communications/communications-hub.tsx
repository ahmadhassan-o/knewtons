// Communications hub. Hits getMessageStats once for the header
// counters, then routes to the active sub-tab. Each sub-tab owns its
// own queries.
"use client";
import * as React from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import {
  Send,
  History,
  FileText,
  Settings as SettingsIcon,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { formatPKR } from "@/lib/format";
import { Skeleton } from "@/components/ui/skeleton";
import { ComposeForm } from "./compose-form";
import { MessageLog } from "./message-log";
import { TemplatesTab } from "./templates-tab";
import { SettingsTab } from "./settings-tab";

type Tab = "send" | "log" | "templates" | "settings";

const TABS: {
  id: Tab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "send", label: "Send", icon: Send },
  { id: "log", label: "Message log", icon: History },
  { id: "templates", label: "Templates", icon: FileText },
  { id: "settings", label: "Settings", icon: SettingsIcon },
];

function asTab(v: string | null | undefined): Tab {
  if (v === "log" || v === "templates" || v === "settings") return v;
  return "send";
}

export function CommunicationsHub({
  branchId,
  initialTab,
  canManage,
}: {
  branchId: string;
  initialTab: string;
  canManage: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const active = asTab(params.get("tab") ?? initialTab);

  const stats = trpc.communication.getMessageStats.useQuery({
    branchId,
    days: 30,
  });

  function setTab(tab: Tab) {
    const next = new URLSearchParams(params.toString());
    if (tab === "send") next.delete("tab");
    else next.set("tab", tab);
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname);
  }

  return (
    <div>
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
          Communications
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Send SMS and WhatsApp to parents and staff. Email goes through
          your team-invite flow.
        </p>
      </header>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Sent today"
          value={stats.data ? stats.data.sentToday : null}
          isLoading={stats.isLoading}
        />
        <StatCard
          label="Sent this month"
          value={stats.data ? stats.data.sentThisMonth : null}
          isLoading={stats.isLoading}
        />
        <StatCard
          label="Failed (30d)"
          value={stats.data ? stats.data.failedLast30 : null}
          tint={
            stats.data && stats.data.failedLast30 > 0
              ? "text-danger-fg"
              : undefined
          }
          isLoading={stats.isLoading}
        />
        <StatCard
          label="Estimated cost (this month)"
          value={
            stats.data
              ? formatPKR(stats.data.totalCostThisMonth, { withDecimals: true })
              : null
          }
          isLoading={stats.isLoading}
        />
      </div>

      <nav className="mt-5 flex flex-wrap gap-1 border-b border-border-soft">
        {TABS.map((t) => {
          const isActive = t.id === active;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-t-lg px-3 py-2 text-sm font-medium transition",
                isActive
                  ? "border-b-2 border-primary-700 text-primary-700"
                  : "border-b-2 border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              <t.icon className="size-4" />
              {t.label}
            </button>
          );
        })}
      </nav>

      <div className="mt-5">
        {active === "send" && (
          <ComposeForm branchId={branchId} canManage={canManage} />
        )}
        {active === "log" && <MessageLog branchId={branchId} />}
        {active === "templates" && (
          <TemplatesTab branchId={branchId} canManage={canManage} />
        )}
        {active === "settings" && (
          <SettingsTab branchId={branchId} canManage={canManage} />
        )}
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  tint,
  isLoading,
}: {
  label: string;
  value: number | string | null;
  tint?: string;
  isLoading: boolean;
}) {
  return (
    <div className="rounded-xl border border-border-soft bg-card p-4 shadow-[0_1px_0_rgba(20,26,16,0.03)]">
      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
        {label}
      </p>
      <div className="mt-1">
        {isLoading ? (
          <Skeleton className="h-7 w-20" />
        ) : (
          <p
            className={cn(
              "text-xl font-bold tabular-nums",
              tint ?? "text-foreground",
            )}
          >
            {value ?? "—"}
          </p>
        )}
      </div>
    </div>
  );
}
