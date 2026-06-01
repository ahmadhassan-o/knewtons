// Attendance hub. Tabs are URL-driven (?tab=...) so links from the
// branch dashboard / sidebar can deep-link, and a refresh keeps the
// user on the same view. The Today tab carries the daily marking grid;
// the others render their own tab-scoped components.
"use client";
import * as React from "react";
import Link from "next/link";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { format } from "date-fns";
import { CalendarCheck, BarChart3, History, Cpu } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { SetupGate } from "@/components/branch/common/setup-gate";
import { TodayMarkingTab } from "./today-marking-tab";
import { PastSessionsTab } from "./past-sessions-tab";
import { ReportsTab } from "./reports-tab";
import { DevicesTab } from "./devices-tab";

type Tab = "today" | "past" | "reports" | "devices";

const TABS: { id: Tab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "today", label: "Today's marking", icon: CalendarCheck },
  { id: "past", label: "Past sessions", icon: History },
  { id: "reports", label: "Reports", icon: BarChart3 },
  { id: "devices", label: "Devices", icon: Cpu },
];

function asTab(v: string | null | undefined): Tab {
  if (v === "past" || v === "reports" || v === "devices") return v;
  return "today";
}

export function AttendanceHub({
  branchId,
  initialTab,
  canMark,
  canManageDevices,
}: {
  branchId: string;
  initialTab: string;
  canMark: boolean;
  canManageDevices: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const active = asTab(params.get("tab") ?? initialTab);

  function setTab(tab: Tab) {
    const next = new URLSearchParams(params.toString());
    if (tab === "today") next.delete("tab");
    else next.set("tab", tab);
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname);
  }

  const today = trpc.attendance.branchAttendanceToday.useQuery({ branchId });

  // Setup gate: marking the register needs classes with sections. We
  // reuse class.listForBranch (each class carries its `sections` array)
  // so there's no parallel check query. Past sessions / reports stay
  // accessible — historical data may still be meaningful even if the
  // current setup is empty.
  const classListQuery = trpc.class.listForBranch.useQuery({ branchId });
  const classesLoaded = !classListQuery.isLoading;
  const hasClassWithSections = (classListQuery.data ?? []).some(
    (c) => (c.sections?.length ?? 0) > 0,
  );

  const todayLabel = format(new Date(), "EEEE, MMM d");
  const pct = today.data
    ? today.data.totalEnrolled === 0
      ? 0
      : Math.round((today.data.totalMarked / today.data.totalEnrolled) * 100)
    : 0;

  return (
    <div>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Attendance
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {todayLabel}
            {today.data && (
              <>
                {" · "}
                <span className="font-semibold text-foreground">
                  {pct}% marked
                </span>
                {", "}
                <span className="text-success-fg">
                  {today.data.totalPresent} present
                </span>
                {", "}
                <span className="text-danger-fg">
                  {today.data.totalAbsent} absent
                </span>
              </>
            )}
          </p>
        </div>
      </header>

      <nav className="mt-5 flex flex-wrap gap-1 border-b border-border-soft">
        {TABS.map((t) => {
          const isActive = t.id === active;
          return (
            <Link
              key={t.id}
              href={t.id === "today" ? "?" : `?tab=${t.id}`}
              onClick={(e) => {
                e.preventDefault();
                setTab(t.id);
              }}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-t-lg px-3 py-2 text-sm font-medium transition",
                isActive
                  ? "border-b-2 border-primary-700 text-primary-700"
                  : "border-b-2 border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              <t.icon className="size-4" />
              {t.label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-5">
        {active === "today" && classesLoaded && !hasClassWithSections ? (
          <SetupGate
            icon={<CalendarCheck className="size-7" />}
            title="Add classes and sections first"
            description="Attendance is marked per class section. Configure your branch's classes (and at least one section under each) before you can mark a register."
            primaryCta={{
              label: "Set up classes",
              href: `/b/${branchId}/settings/classes`,
            }}
          />
        ) : active === "today" ? (
          <TodayMarkingTab branchId={branchId} canMark={canMark} />
        ) : null}
        {active === "past" && (
          <PastSessionsTab branchId={branchId} canMark={canMark} />
        )}
        {active === "reports" && <ReportsTab branchId={branchId} />}
        {active === "devices" && (
          <DevicesTab
            branchId={branchId}
            canManage={canManageDevices}
          />
        )}
      </div>
    </div>
  );
}
