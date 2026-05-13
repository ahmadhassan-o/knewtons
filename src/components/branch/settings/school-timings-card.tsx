"use client";
import * as React from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import type { Branch } from "@/db/schema/branches";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/onboarding/field";
import { SettingsSection } from "@/components/owner/settings/section";

const DEFAULTS = {
  start: "08:00",
  end: "14:00",
  lunch: "11:00",
};

// Postgres time columns come back as "HH:MM:SS"; the <input type=time>
// element wants "HH:MM". We round-trip through this helper to keep
// both sides happy.
function toTimeInput(value: string | null | undefined): string {
  if (!value) return "";
  return value.length >= 5 ? value.slice(0, 5) : value;
}

export function SchoolTimingsCard({
  branch,
  canEdit,
}: {
  branch: Branch;
  canEdit: boolean;
}) {
  const utils = trpc.useUtils();
  const update = trpc.branch.updateSettings.useMutation();

  const [start, setStart] = React.useState(
    toTimeInput(branch.schoolStartTime) || DEFAULTS.start,
  );
  const [end, setEnd] = React.useState(
    toTimeInput(branch.schoolEndTime) || DEFAULTS.end,
  );
  const [lunch, setLunch] = React.useState(
    toTimeInput(branch.lunchTime) || DEFAULTS.lunch,
  );
  const [error, setError] = React.useState<string | null>(null);

  async function onSave() {
    setError(null);
    if (!start || !end) {
      setError("Start and end times are required.");
      return;
    }
    if (end <= start) {
      setError("End time must be after the start time.");
      return;
    }
    if (lunch && (lunch < start || lunch > end)) {
      setError("Lunch time must fall between start and end.");
      return;
    }
    try {
      await update.mutateAsync({
        branchId: branch.id,
        schoolStartTime: start,
        schoolEndTime: end,
        lunchTime: lunch || null,
      });
      await utils.branch.get.invalidate({ id: branch.id });
      toast.success("School timings saved.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save timings");
    }
  }

  return (
    <SettingsSection
      title="School timings"
      description="Default school start, end, and lunch times for this branch."
      footer={
        canEdit && (
          <Button
            variant="action"
            disabled={update.isPending}
            onClick={onSave}
          >
            {update.isPending && <Loader2 className="size-4 animate-spin" />}
            {update.isPending ? "Saving…" : "Save timings"}
          </Button>
        )
      }
    >
      <div className="grid gap-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="School start" hint="Default 08:00">
            <Input
              type="time"
              value={start}
              onChange={(e) => setStart(e.target.value)}
              disabled={!canEdit}
            />
          </Field>
          <Field label="School end" hint="Default 14:00">
            <Input
              type="time"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
              disabled={!canEdit}
            />
          </Field>
          <Field label="Lunch / break" hint="Default 11:00">
            <Input
              type="time"
              value={lunch}
              onChange={(e) => setLunch(e.target.value)}
              disabled={!canEdit}
            />
          </Field>
        </div>
        {error && <p className="text-xs text-danger-fg">{error}</p>}
      </div>
    </SettingsSection>
  );
}
