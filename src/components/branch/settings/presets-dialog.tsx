// Quick-add presets dialog. Two-pane UX: a list of preset cards on the
// left, a preview list of what gets created on the right (or below at
// mobile widths). Selecting a card sets the active preset; "Apply preset"
// fires class.bulkCreate with that preset's classes array.
//
// Presets themselves live in src/lib/class-presets.ts — they're not
// stored in the DB; this dialog just renders them and submits to the
// bulkCreate procedure.
"use client";
import * as React from "react";
import { toast } from "sonner";
import { Loader2, ChevronRight } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CLASS_PRESETS, type ClassPreset } from "@/lib/class-presets";
import { cn } from "@/lib/utils";

export function PresetsDialog({
  open,
  onOpenChange,
  branchId,
  onApplied,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  branchId: string;
  onApplied: () => void | Promise<void>;
}) {
  const bulkCreate = trpc.class.bulkCreate.useMutation();
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const selected: ClassPreset | undefined = React.useMemo(
    () => CLASS_PRESETS.find((p) => p.id === selectedId),
    [selectedId],
  );

  // Default to the first preset whenever the dialog reopens — gives the
  // user immediate context instead of an empty preview pane.
  React.useEffect(() => {
    if (open) setSelectedId(CLASS_PRESETS[0]?.id ?? null);
  }, [open]);

  async function applyPreset() {
    if (!selected) return;
    try {
      const res = await bulkCreate.mutateAsync({
        branchId,
        classes: selected.classes.map((c) => ({
          name: c.name,
          level: c.level,
          shift: c.shift ?? "all_day",
          sections: c.sections.map((s) => ({
            name: s.name,
            ...(s.capacity != null ? { capacity: s.capacity } : {}),
          })),
        })),
      });
      toast.success(
        `Created ${res.count} ${res.count === 1 ? "class" : "classes"}.`,
      );
      onOpenChange(false);
      await onApplied();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not apply preset.");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Quick add presets</DialogTitle>
          <DialogDescription>
            Pick a template to set up a typical school structure in one click.
            Everything created can be edited or deleted later.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-[1fr_1fr] sm:gap-5">
          <div className="grid max-h-[55vh] gap-2 overflow-y-auto pr-1">
            {CLASS_PRESETS.map((preset) => {
              const total = preset.classes.length;
              const isSelected = preset.id === selectedId;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setSelectedId(preset.id)}
                  className={cn(
                    "group flex items-start gap-3 rounded-xl border bg-card p-3 text-left transition",
                    isSelected
                      ? "border-primary-600 bg-primary-50/40 shadow-[0_1px_0_rgba(20,26,16,0.03)]"
                      : "border-border-soft hover:border-primary-200 hover:bg-primary-50/30",
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-foreground">
                        {preset.name}
                      </p>
                      <span className="rounded bg-primary-100 px-1.5 py-0.5 text-[10px] font-semibold text-primary-700 tabular-nums">
                        {total} {total === 1 ? "class" : "classes"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {preset.description}
                    </p>
                  </div>
                  <ChevronRight
                    className={cn(
                      "mt-1 size-4 transition",
                      isSelected
                        ? "text-primary-600"
                        : "text-tertiary-foreground group-hover:text-primary-600",
                    )}
                  />
                </button>
              );
            })}
          </div>

          <aside className="rounded-xl border border-border-soft bg-background-subtle p-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Preview
            </p>
            {selected ? (
              <>
                <p className="mt-1 text-sm font-semibold text-foreground">
                  {selected.name}
                </p>
                <ul className="mt-2 max-h-[44vh] space-y-1 overflow-y-auto text-xs">
                  {selected.classes.map((c, i) => (
                    <li
                      key={`${c.name}-${i}`}
                      className="flex items-center justify-between gap-2 rounded-md bg-card px-2 py-1.5"
                    >
                      <span className="truncate text-foreground">{c.name}</span>
                      <span className="shrink-0 text-tertiary-foreground">
                        {c.sections.map((s) => s.name).join(", ")}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="mt-2 text-xs text-muted-foreground">
                Pick a preset to preview the classes that will be created.
              </p>
            )}
          </aside>
        </div>

        <DialogFooter className="-mx-4 -mb-4 px-4 py-3">
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={bulkCreate.isPending}
          >
            Cancel
          </Button>
          <Button
            variant="action"
            disabled={!selected || bulkCreate.isPending}
            onClick={applyPreset}
          >
            {bulkCreate.isPending && <Loader2 className="size-4 animate-spin" />}
            {bulkCreate.isPending ? "Applying…" : "Apply preset"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
