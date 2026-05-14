// Academic terms editor + test-rollup configuration. Two logical
// sections behind one card chrome:
//   1) Term list — inline-rename, active toggle, reorder (up/down), and
//      delete. New rows append at the bottom of the list.
//   2) Rollup settings — toggle whether class-test marks roll up into
//      exam result cards, plus a 0–50% weight slider.
//
// Keeps everything client-driven against trpc; the parent page hands
// down the branch row and `canEdit` (manage_students).
"use client";
import * as React from "react";
import { toast } from "sonner";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import type { Branch } from "@/db/schema/branches";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SettingsSection } from "@/components/owner/settings/section";

export function AcademicTermsCard({
  branch,
  canEdit,
}: {
  branch: Branch;
  canEdit: boolean;
}) {
  const utils = trpc.useUtils();
  const termsQuery = trpc.academicTerm.list.useQuery({ branchId: branch.id });
  const create = trpc.academicTerm.create.useMutation();
  const updateTerm = trpc.academicTerm.update.useMutation();
  const deleteTerm = trpc.academicTerm.delete.useMutation();
  const reorder = trpc.academicTerm.reorder.useMutation();
  const seed = trpc.branch.seedDefaultTerms.useMutation();
  const saveRollup = trpc.branch.updateTestRollupSettings.useMutation();

  const [newName, setNewName] = React.useState("");
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editName, setEditName] = React.useState("");

  // Rollup form state — initialised from branch, persisted on save.
  const [rollupEnabled, setRollupEnabled] = React.useState<boolean>(
    branch.testsRollupEnabled,
  );
  const [rollupWeight, setRollupWeight] = React.useState<number>(
    branch.testsWeightPercent,
  );
  // Reflect parent-driven branch updates (e.g. after invalidation).
  React.useEffect(() => {
    setRollupEnabled(branch.testsRollupEnabled);
    setRollupWeight(branch.testsWeightPercent);
  }, [branch.testsRollupEnabled, branch.testsWeightPercent]);

  const terms = termsQuery.data ?? [];

  async function onAdd() {
    const name = newName.trim();
    if (!name) return;
    try {
      await create.mutateAsync({ branchId: branch.id, name });
      setNewName("");
      await utils.academicTerm.list.invalidate({ branchId: branch.id });
      toast.success("Term added.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not add term.");
    }
  }

  async function onRename(id: string) {
    const name = editName.trim();
    if (!name) return;
    try {
      await updateTerm.mutateAsync({ id, name });
      setEditingId(null);
      setEditName("");
      await utils.academicTerm.list.invalidate({ branchId: branch.id });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not rename.");
    }
  }

  async function onToggleActive(id: string, next: boolean) {
    try {
      await updateTerm.mutateAsync({ id, isActive: next });
      await utils.academicTerm.list.invalidate({ branchId: branch.id });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not update.");
    }
  }

  async function onDelete(id: string) {
    if (!window.confirm("Delete this term? Existing exams keep working.")) return;
    try {
      await deleteTerm.mutateAsync({ id });
      await utils.academicTerm.list.invalidate({ branchId: branch.id });
      toast.success("Term deleted.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not delete.");
    }
  }

  async function onMove(idx: number, direction: -1 | 1) {
    const target = idx + direction;
    if (target < 0 || target >= terms.length) return;
    const next = terms.slice();
    const tmp = next[idx]!;
    next[idx] = next[target]!;
    next[target] = tmp;
    try {
      await reorder.mutateAsync({
        branchId: branch.id,
        orderedIds: next.map((t) => t.id),
      });
      await utils.academicTerm.list.invalidate({ branchId: branch.id });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not reorder.");
    }
  }

  async function onSeed() {
    try {
      const res = await seed.mutateAsync({ branchId: branch.id });
      if (res.seeded === 0) {
        toast.info("Default terms already in place.");
      } else {
        toast.success(`Seeded ${res.seeded} terms.`);
      }
      await utils.academicTerm.list.invalidate({ branchId: branch.id });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not seed.");
    }
  }

  async function onSaveRollup() {
    try {
      await saveRollup.mutateAsync({
        branchId: branch.id,
        enabled: rollupEnabled,
        weightPercent: rollupWeight,
      });
      await utils.branch.get.invalidate({ id: branch.id });
      toast.success("Test rollup settings saved.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save.");
    }
  }

  const examWeight = 100 - rollupWeight;

  return (
    <SettingsSection
      title="Academic Terms"
      description="Configure your school's academic year structure."
    >
      <div className="grid gap-5">
        <div>
          {termsQuery.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading terms…</p>
          ) : terms.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border-soft bg-background-subtle/40 p-6 text-center">
              <p className="text-sm text-muted-foreground">
                No terms set up yet.
              </p>
              {canEdit && (
                <Button
                  variant="action"
                  className="mt-3"
                  onClick={onSeed}
                  disabled={seed.isPending}
                >
                  {seed.isPending && (
                    <Loader2 className="size-4 animate-spin" />
                  )}
                  Seed default terms
                </Button>
              )}
            </div>
          ) : (
            <ul className="grid gap-2">
              {terms.map((t, idx) => {
                const isEditing = editingId === t.id;
                return (
                  <li
                    key={t.id}
                    className={cn(
                      "flex flex-wrap items-center gap-2 rounded-lg border border-border-soft bg-card px-3 py-2",
                      !t.isActive && "opacity-60",
                    )}
                  >
                    <div className="flex shrink-0 flex-col">
                      <button
                        type="button"
                        onClick={() => onMove(idx, -1)}
                        disabled={!canEdit || idx === 0 || reorder.isPending}
                        className="grid size-5 place-items-center rounded text-muted-foreground hover:bg-background-subtle disabled:opacity-30"
                        aria-label="Move up"
                      >
                        <ArrowUp className="size-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onMove(idx, 1)}
                        disabled={
                          !canEdit ||
                          idx === terms.length - 1 ||
                          reorder.isPending
                        }
                        className="grid size-5 place-items-center rounded text-muted-foreground hover:bg-background-subtle disabled:opacity-30"
                        aria-label="Move down"
                      >
                        <ArrowDown className="size-3" />
                      </button>
                    </div>
                    {isEditing ? (
                      <>
                        <Input
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") onRename(t.id);
                            if (e.key === "Escape") setEditingId(null);
                          }}
                          className="h-8 max-w-[220px] text-sm"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => onRename(t.id)}
                          className="grid size-7 place-items-center rounded text-success-fg hover:bg-success-bg/40"
                          aria-label="Save"
                        >
                          <Check className="size-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="grid size-7 place-items-center rounded text-muted-foreground hover:bg-background-subtle"
                          aria-label="Cancel"
                        >
                          <X className="size-4" />
                        </button>
                      </>
                    ) : (
                      <>
                        <span className="text-sm font-medium text-foreground">
                          {t.name}
                        </span>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(t.id);
                              setEditName(t.name);
                            }}
                            className="grid size-7 place-items-center rounded text-muted-foreground hover:bg-background-subtle"
                            aria-label="Edit name"
                          >
                            <Pencil className="size-3.5" />
                          </button>
                        )}
                      </>
                    )}
                    <label
                      className={cn(
                        "ml-auto inline-flex cursor-pointer items-center gap-1 text-xs text-muted-foreground",
                        !canEdit && "cursor-not-allowed opacity-70",
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={t.isActive}
                        onChange={(e) => onToggleActive(t.id, e.target.checked)}
                        disabled={!canEdit}
                        className="size-4 accent-primary-600"
                      />
                      Active
                    </label>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => onDelete(t.id)}
                        className="grid size-7 place-items-center rounded text-danger-fg hover:bg-danger-bg/40"
                        aria-label="Delete term"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {canEdit && terms.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") onAdd();
                }}
                placeholder="New term name (e.g. Mid Term)"
                className="h-9 max-w-[260px]"
              />
              <Button
                variant="action"
                onClick={onAdd}
                disabled={create.isPending || newName.trim().length === 0}
              >
                {create.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Plus className="size-4" />
                )}
                Add term
              </Button>
            </div>
          )}
        </div>

        <details className="rounded-lg border border-border-soft bg-background-subtle/40 p-3 [&[open]>summary]:mb-3">
          <summary className="cursor-pointer text-sm font-semibold text-foreground">
            Test Rollup Settings
          </summary>
          <div className="grid gap-3">
            <label
              className={cn(
                "flex items-start gap-2 text-sm",
                !canEdit && "opacity-70",
              )}
            >
              <input
                type="checkbox"
                checked={rollupEnabled}
                onChange={(e) => setRollupEnabled(e.target.checked)}
                disabled={!canEdit}
                className="mt-0.5 size-4 accent-primary-600"
              />
              <span>
                Enable test marks rollup in exam results
                <span className="block text-xs text-muted-foreground">
                  Class-test averages appear alongside exam marks on result
                  cards.
                </span>
              </span>
            </label>

            <div
              className={cn(
                "grid gap-2",
                !rollupEnabled && "opacity-50 pointer-events-none",
              )}
            >
              <label className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Tests contribute % to combined total
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={rollupWeight}
                  onChange={(e) =>
                    setRollupWeight(
                      Math.max(0, Math.min(50, Number(e.target.value) || 0)),
                    )
                  }
                  disabled={!canEdit}
                  className="h-9 w-20 rounded border border-input bg-card px-2 text-right text-sm"
                />
                <span className="text-sm text-muted-foreground">%</span>
              </div>
              <p className="text-xs text-muted-foreground">
                Example: If tests carry {rollupWeight}%, then in a 100-mark exam
                the exam contributes {examWeight}% and tests contribute{" "}
                {rollupWeight}%.
              </p>
            </div>

            {canEdit && (
              <div className="flex justify-end">
                <Button
                  variant="action"
                  onClick={onSaveRollup}
                  disabled={saveRollup.isPending}
                >
                  {saveRollup.isPending && (
                    <Loader2 className="size-4 animate-spin" />
                  )}
                  Save rollup settings
                </Button>
              </div>
            )}
          </div>
        </details>
      </div>
    </SettingsSection>
  );
}
