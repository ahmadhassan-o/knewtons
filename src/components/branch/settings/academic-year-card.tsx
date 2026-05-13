"use client";
import * as React from "react";
import { format } from "date-fns";
import { Calendar, Info } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { SettingsSection } from "@/components/owner/settings/section";
import { Skeleton } from "@/components/ui/skeleton";

function tryFormat(d: string | null | undefined): string {
  if (!d) return "—";
  try {
    return format(new Date(d), "PP");
  } catch {
    return "—";
  }
}

export function AcademicYearCard() {
  const yearsQuery = trpc.institution.listAcademicYears.useQuery();
  const active = (yearsQuery.data ?? []).find((y) => y.isActive) ?? null;

  return (
    <SettingsSection
      title="Academic year"
      description="The active year drives admissions, exams, and result cards."
      action={
        <span className="inline-flex h-6 items-center gap-1 rounded-full bg-background-subtle px-2.5 text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground ring-1 ring-inset ring-border-soft">
          <Info className="size-3" /> Owner-managed
        </span>
      }
    >
      {yearsQuery.isLoading ? (
        <Skeleton className="h-20 rounded-lg" />
      ) : active ? (
        <div className="grid gap-3">
          <div className="flex items-center gap-3 rounded-xl border border-border-soft bg-background-subtle/40 p-4">
            <div className="grid size-10 place-items-center rounded-lg bg-primary-100 text-primary-700">
              <Calendar className="size-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-base font-semibold text-foreground">
                {active.name}
              </p>
              <p className="text-xs text-muted-foreground">
                {tryFormat(active.startDate)} — {tryFormat(active.endDate)}
              </p>
            </div>
            <span className="rounded-full bg-success-bg px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-success-fg ring-1 ring-inset ring-success/20">
              Active
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            The academic year is shared across all branches in this institution.
            Ask the owner to roll it over from{" "}
            <span className="font-medium text-foreground">
              Settings → Academic year
            </span>{" "}
            when the new session starts.
          </p>
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-border-soft bg-card px-4 py-6 text-center text-sm text-muted-foreground">
          No active academic year configured yet.
        </p>
      )}
    </SettingsSection>
  );
}
