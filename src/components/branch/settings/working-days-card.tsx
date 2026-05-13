"use client";
import * as React from "react";
import { toast } from "sonner";
import { Loader2, Info } from "lucide-react";
import type { Branch } from "@/db/schema/branches";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { SettingsSection } from "@/components/owner/settings/section";

type DayCode = "mon" | "tue" | "wed" | "thu" | "fri" | "sat";
const DAYS: { code: DayCode; label: string }[] = [
  { code: "mon", label: "Mon" },
  { code: "tue", label: "Tue" },
  { code: "wed", label: "Wed" },
  { code: "thu", label: "Thu" },
  { code: "fri", label: "Fri" },
  { code: "sat", label: "Sat" },
];

export function WorkingDaysCard({
  branch,
  canEdit,
}: {
  branch: Branch;
  canEdit: boolean;
}) {
  const utils = trpc.useUtils();
  const update = trpc.branch.updateSettings.useMutation();

  // Filter the schema default down to the codes we know — guards against
  // any junk that might've ended up in the jsonb column.
  const initialDays = React.useMemo(() => {
    const known = new Set(DAYS.map((d) => d.code));
    return new Set(
      (branch.workingDays ?? []).filter((d): d is DayCode =>
        known.has(d as DayCode),
      ),
    );
  }, [branch.workingDays]);

  const [days, setDays] = React.useState<Set<DayCode>>(initialDays);
  const [halfDay, setHalfDay] = React.useState<boolean>(branch.saturdayHalfDay);

  function toggle(code: DayCode) {
    if (!canEdit) return;
    const next = new Set(days);
    if (next.has(code)) next.delete(code);
    else next.add(code);
    if (next.size === 0) {
      toast.error("At least one working day is required.");
      return;
    }
    setDays(next);
  }

  async function onSave() {
    if (days.size === 0) {
      toast.error("Pick at least one working day.");
      return;
    }
    try {
      const ordered = DAYS.map((d) => d.code).filter((c) => days.has(c));
      await update.mutateAsync({
        branchId: branch.id,
        workingDays: ordered,
        saturdayHalfDay: halfDay,
      });
      await utils.branch.get.invalidate({ id: branch.id });
      toast.success("Working days saved.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    }
  }

  const saturdayActive = days.has("sat");

  return (
    <SettingsSection
      title="Working days"
      description="Days the branch operates. Sunday is always off."
      footer={
        canEdit && (
          <Button
            variant="action"
            disabled={update.isPending}
            onClick={onSave}
          >
            {update.isPending && <Loader2 className="size-4 animate-spin" />}
            {update.isPending ? "Saving…" : "Save working days"}
          </Button>
        )
      }
    >
      <div className="grid gap-4">
        <div className="flex flex-wrap gap-2">
          {DAYS.map((d) => {
            const active = days.has(d.code);
            return (
              <button
                key={d.code}
                type="button"
                onClick={() => toggle(d.code)}
                disabled={!canEdit}
                className={cn(
                  "min-w-[64px] rounded-lg border px-3 py-2 text-sm font-medium transition",
                  active
                    ? "border-primary-600 bg-primary-50 text-primary-700"
                    : "border-border-soft bg-card text-muted-foreground hover:border-primary-200",
                  !canEdit && "cursor-not-allowed opacity-70",
                )}
                aria-pressed={active}
              >
                {d.label}
              </button>
            );
          })}
          <div
            title="Sunday is always off"
            className="inline-flex min-w-[64px] cursor-not-allowed items-center justify-center gap-1 rounded-lg border border-dashed border-border-soft bg-background-subtle px-3 py-2 text-sm font-medium text-muted-foreground"
          >
            Sun
          </div>
        </div>
        <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <Info className="size-3.5" />
          Sunday is off — it cannot be toggled on.
        </p>

        {saturdayActive && (
          <label
            className={cn(
              "flex items-start gap-3 rounded-xl border border-border-soft bg-background-subtle/40 p-3",
              !canEdit && "opacity-70",
            )}
          >
            <input
              type="checkbox"
              checked={halfDay}
              onChange={(e) => setHalfDay(e.target.checked)}
              disabled={!canEdit}
              className="mt-0.5 size-4 rounded border-input accent-primary-600"
            />
            <span className="text-sm text-foreground">
              Saturday is a half-day
              <span className="block text-xs text-muted-foreground">
                School closes early on Saturdays — usually around lunch.
              </span>
            </span>
          </label>
        )}
      </div>
    </SettingsSection>
  );
}
