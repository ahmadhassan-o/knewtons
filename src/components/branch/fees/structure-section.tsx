// Fee structure-per-class card. Pick a class, edit each category's
// amount + due day + fine inline, then save (single setForClass call).
// "Copy from another class" and "Copy from last year" actions live in
// dialogs that call the dedicated procedures.
"use client";
import * as React from "react";
import { toast } from "sonner";
import {
  Loader2,
  GraduationCap,
  Save,
  Copy,
  History,
  LayoutTemplate,
  AlertTriangle,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field } from "@/components/onboarding/field";

type CategoryType = "monthly" | "one_time" | "term" | "annual";

type Row = {
  feeCategoryId: string;
  categoryName: string;
  categoryCode: string;
  categoryType: CategoryType;
  amount: string;
  dueDayOfMonth: number;
  finePerDay: string;
  fineAfterDays: number;
  fineMaxAmount: string;
  isActive: boolean;
  // Tracks if a structure exists already; used to decide whether to
  // include the row in the save payload.
  exists: boolean;
};

export function StructureSection({
  branchId,
  canManage,
  onScrollToCategories,
}: {
  branchId: string;
  canManage: boolean;
  onScrollToCategories: () => void;
}) {
  const utils = trpc.useUtils();
  const classesQuery = trpc.class.listForBranch.useQuery({ branchId });
  const categoriesQuery = trpc.feeCategory.list.useQuery({
    branchId,
    includeInactive: false,
  });

  const [classId, setClassId] = React.useState<string>("");

  const structureQuery = trpc.feeStructure.listForClass.useQuery(
    { classId },
    { enabled: !!classId },
  );

  const setForClass = trpc.feeStructure.setForClass.useMutation();

  const [rows, setRows] = React.useState<Row[]>([]);
  const [dirty, setDirty] = React.useState(false);

  const yearId = structureQuery.data?.yearId ?? null;
  const categories = categoriesQuery.data ?? [];

  // Whenever the class or upstream data changes, rebuild rows from
  // categories ⨝ existing structures.
  React.useEffect(() => {
    if (!classId) {
      setRows([]);
      setDirty(false);
      return;
    }
    if (categoriesQuery.isLoading || structureQuery.isLoading) return;
    const existing = new Map(
      (structureQuery.data?.rows ?? []).map((r) => [
        r.structure.feeCategoryId,
        r.structure,
      ]),
    );
    const next: Row[] = categories.map((cat) => {
      const struct = existing.get(cat.id);
      return {
        feeCategoryId: cat.id,
        categoryName: cat.name,
        categoryCode: cat.code,
        categoryType: cat.type,
        amount: struct?.amount ?? cat.defaultAmount ?? "",
        dueDayOfMonth: struct?.dueDayOfMonth ?? 10,
        finePerDay: struct?.finePerDay ?? "0",
        fineAfterDays: struct?.fineAfterDays ?? 7,
        fineMaxAmount: struct?.fineMaxAmount ?? "",
        isActive: struct?.isActive ?? false,
        exists: !!struct,
      };
    });
    setRows(next);
    setDirty(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    classId,
    categoriesQuery.data,
    structureQuery.data,
    categoriesQuery.isLoading,
    structureQuery.isLoading,
  ]);

  function updateRow(idx: number, patch: Partial<Row>) {
    setRows((current) => {
      const next = current.slice();
      next[idx] = { ...next[idx], ...patch };
      return next;
    });
    setDirty(true);
  }

  async function handleSave() {
    if (!classId || !yearId) return;
    const items = rows
      .filter((r) => r.isActive)
      .map((r) => {
        const amountNum = Number(r.amount);
        if (!Number.isFinite(amountNum) || amountNum < 0) {
          throw new Error(`Invalid amount for "${r.categoryName}"`);
        }
        return {
          feeCategoryId: r.feeCategoryId,
          amount: amountNum,
          dueDayOfMonth: r.dueDayOfMonth,
          finePerDay: r.finePerDay ? Number(r.finePerDay) : 0,
          fineAfterDays: r.fineAfterDays,
          fineMaxAmount:
            r.fineMaxAmount && r.fineMaxAmount !== ""
              ? Number(r.fineMaxAmount)
              : undefined,
        };
      });

    try {
      await setForClass.mutateAsync({
        classId,
        academicYearId: yearId,
        items,
      });
      toast.success("Fee structure saved.");
      setDirty(false);
      await utils.feeStructure.listForClass.invalidate({ classId });
      await utils.feeStructure.listForBranch.invalidate({ branchId });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    }
  }

  const [copyOpen, setCopyOpen] = React.useState(false);
  const [yearCopyOpen, setYearCopyOpen] = React.useState(false);
  const [templateOpen, setTemplateOpen] = React.useState(false);

  const noCategoriesYet = !categoriesQuery.isLoading && categories.length === 0;
  const noClasses = !classesQuery.isLoading && (classesQuery.data ?? []).length === 0;

  return (
    <section className="rounded-2xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
      <header className="flex items-start justify-between gap-3 border-b border-border-soft px-5 py-4">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-foreground md:text-lg">
            Fee structure by class
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Set fees per class for the current academic year.
          </p>
        </div>
        {canManage && classId && !noCategoriesYet && (
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setTemplateOpen(true)}
            >
              <LayoutTemplate className="size-4" /> Apply template
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setCopyOpen(true)}
            >
              <Copy className="size-4" /> Copy from another class
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setYearCopyOpen(true)}
            >
              <History className="size-4" /> Copy from last year
            </Button>
          </div>
        )}
      </header>

      <div className="px-5 py-4">
        {noCategoriesYet ? (
          <div className="grid place-items-center gap-3 rounded-xl border border-dashed border-border-soft bg-background-subtle/30 px-6 py-10 text-center">
            <p className="text-sm font-medium text-foreground">
              Define fee categories first.
            </p>
            <p className="text-xs text-muted-foreground">
              Add at least one category in the section above before setting
              per-class fees.
            </p>
            <Button variant="action" size="sm" onClick={onScrollToCategories}>
              Go to fee categories
            </Button>
          </div>
        ) : noClasses ? (
          <div className="grid place-items-center gap-2 rounded-xl border border-dashed border-border-soft bg-background-subtle/30 px-6 py-10 text-center">
            <GraduationCap className="size-6 text-tertiary-foreground" />
            <p className="text-sm font-medium text-foreground">
              No classes for the current academic year.
            </p>
            <p className="text-xs text-muted-foreground">
              Add classes from settings before setting fees.
            </p>
          </div>
        ) : (
          <div className="grid gap-3">
            <Field label="Class">
              <select
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 sm:max-w-md"
              >
                <option value="">Select a class…</option>
                {(classesQuery.data ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>

            {!classId ? (
              <p className="rounded-xl border border-dashed border-border-soft bg-background-subtle/30 px-4 py-8 text-center text-xs text-muted-foreground">
                Pick a class to edit its fee structure.
              </p>
            ) : structureQuery.isLoading || categoriesQuery.isLoading ? (
              <Skeleton className="h-40 rounded-xl" />
            ) : (
              <>
                <StructureTable
                  rows={rows}
                  canManage={canManage}
                  onChange={updateRow}
                />
                {canManage && (
                  <div className="flex items-center justify-end gap-2 border-t border-border-soft pt-3">
                    <span className="text-xs text-muted-foreground">
                      {dirty ? "Unsaved changes" : "All changes saved"}
                    </span>
                    <Button
                      variant="action"
                      size="sm"
                      onClick={handleSave}
                      disabled={setForClass.isPending || !dirty}
                    >
                      {setForClass.isPending ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Save className="size-4" />
                      )}
                      Save changes
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {classId && yearId && (
        <CopyFromClassDialog
          open={copyOpen}
          onOpenChange={setCopyOpen}
          branchId={branchId}
          targetClassId={classId}
          academicYearId={yearId}
        />
      )}
      {classId && yearId && (
        <CopyFromYearDialog
          open={yearCopyOpen}
          onOpenChange={setYearCopyOpen}
          classId={classId}
          targetYearId={yearId}
        />
      )}
      {classId && yearId && (
        <ApplyTemplateDialog
          open={templateOpen}
          onOpenChange={setTemplateOpen}
          branchId={branchId}
          classId={classId}
          academicYearId={yearId}
        />
      )}
    </section>
  );
}

// Picks one of the institution's templates and applies it to this
// (preset) branch + class + year. Mirrors the owner-side ApplyDialog
// but with everything except the template selection fixed in advance.
function ApplyTemplateDialog({
  open,
  onOpenChange,
  branchId,
  classId,
  academicYearId,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  branchId: string;
  classId: string;
  academicYearId: string;
}) {
  const utils = trpc.useUtils();
  const templatesQuery = trpc.feeTemplate.list.useQuery(
    { includeInactive: false },
    { enabled: open },
  );
  const [templateId, setTemplateId] = React.useState("");
  const detailQuery = trpc.feeTemplate.getById.useQuery(
    { id: templateId },
    { enabled: open && !!templateId },
  );
  const apply = trpc.feeTemplate.applyToClass.useMutation();
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setTemplateId("");
      setErrorMsg(null);
    }
  }, [open]);

  const templates = templatesQuery.data ?? [];
  const noTemplates = !templatesQuery.isLoading && templates.length === 0;

  async function handleApply() {
    if (!templateId) return;
    setErrorMsg(null);
    try {
      const result = await apply.mutateAsync({
        templateId,
        branchId,
        classId,
        academicYearId,
      });
      toast.success(`Applied — ${result.created} fee lines created.`);
      onOpenChange(false);
      await utils.feeStructure.listForClass.invalidate({ classId });
      await utils.feeStructure.listForBranch.invalidate({ branchId });
    } catch (e) {
      setErrorMsg(
        e instanceof Error ? e.message : "Could not apply template.",
      );
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Apply fee template</DialogTitle>
          <DialogDescription>
            Pick an institution-wide template — its fee lines will replace
            any existing structure for this class and academic year.
          </DialogDescription>
        </DialogHeader>

        {noTemplates ? (
          <div className="rounded-xl border border-dashed border-border-soft bg-background-subtle/30 px-4 py-8 text-center">
            <p className="text-sm font-medium text-foreground">
              No templates yet.
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Templates are defined at the institution level (Owner → Fee
              templates) and reused across branches.
            </p>
          </div>
        ) : (
          <Field label="Template">
            <select
              value={templateId}
              onChange={(e) => setTemplateId(e.target.value)}
              className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
              disabled={templatesQuery.isLoading}
            >
              <option value="">Select a template…</option>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} · {t.lineCount} line{t.lineCount === 1 ? "" : "s"}
                </option>
              ))}
            </select>
          </Field>
        )}

        {templateId && (
          <div className="rounded-lg border border-border-soft bg-background-subtle p-3">
            <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
              Preview · {detailQuery.data?.lines.length ?? 0} fee lines
            </p>
            {detailQuery.isLoading ? (
              <p className="mt-2 text-sm text-muted-foreground">Loading…</p>
            ) : (
              <ul className="mt-2 grid gap-1.5 text-sm">
                {detailQuery.data?.lines.map((l) => (
                  <li
                    key={l.id}
                    className="flex items-center justify-between rounded bg-card px-2.5 py-1.5"
                  >
                    <span className="font-mono text-xs font-semibold text-primary-700">
                      {l.feeCategoryCode}
                    </span>
                    <span className="tabular-nums text-foreground">
                      Rs {Number(l.amount).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger-bg/40 p-3 text-sm text-danger-fg">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <p className="text-xs">{errorMsg}</p>
          </div>
        )}

        <DialogFooter className="-mx-4 -mb-4 px-4 py-3">
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={apply.isPending}
            type="button"
          >
            Cancel
          </Button>
          <Button
            variant="action"
            disabled={!templateId || apply.isPending}
            onClick={handleApply}
            type="button"
          >
            {apply.isPending && <Loader2 className="size-4 animate-spin" />}
            Apply template
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function StructureTable({
  rows,
  canManage,
  onChange,
}: {
  rows: Row[];
  canManage: boolean;
  onChange: (idx: number, patch: Partial<Row>) => void;
}) {
  return (
    <div className="overflow-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border-soft text-left text-xs font-semibold uppercase tracking-[0.1em] text-muted-foreground">
            <th className="w-9 py-2 pr-2">Use</th>
            <th className="py-2 pr-2">Category</th>
            <th className="py-2 pr-2">Amount</th>
            <th className="py-2 pr-2">Due day</th>
            <th className="py-2 pr-2">Fine / day</th>
            <th className="py-2 pr-2">Fine after</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr
              key={r.feeCategoryId}
              className={cn(
                "border-b border-border-soft last:border-b-0",
                !r.isActive && "opacity-60",
              )}
            >
              <td className="py-2 pr-2">
                <input
                  type="checkbox"
                  checked={r.isActive}
                  onChange={(e) =>
                    onChange(i, { isActive: e.target.checked })
                  }
                  disabled={!canManage}
                  className="size-4 rounded border-input accent-primary-600"
                  aria-label={`Use ${r.categoryName}`}
                />
              </td>
              <td className="py-2 pr-2">
                <div className="flex flex-col">
                  <span className="font-medium text-foreground">
                    {r.categoryName}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    {r.categoryCode} ·{" "}
                    {r.categoryType === "monthly"
                      ? "Monthly"
                      : r.categoryType === "one_time"
                        ? "One-time"
                        : r.categoryType === "term"
                          ? "Term"
                          : "Annual"}
                  </span>
                </div>
              </td>
              <td className="py-2 pr-2">
                <div className="relative">
                  <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-muted-foreground">
                    Rs
                  </span>
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    value={r.amount}
                    onChange={(e) =>
                      onChange(i, { amount: e.target.value })
                    }
                    disabled={!canManage || !r.isActive}
                    className="h-8 pl-8 text-sm"
                  />
                </div>
              </td>
              <td className="py-2 pr-2">
                <Input
                  type="number"
                  min={1}
                  max={31}
                  value={r.dueDayOfMonth}
                  onChange={(e) =>
                    onChange(i, {
                      dueDayOfMonth: Number(e.target.value) || 10,
                    })
                  }
                  disabled={
                    !canManage ||
                    !r.isActive ||
                    r.categoryType !== "monthly"
                  }
                  className="h-8 w-20 text-sm"
                />
              </td>
              <td className="py-2 pr-2">
                <div className="relative">
                  <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-muted-foreground">
                    Rs
                  </span>
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    value={r.finePerDay}
                    onChange={(e) =>
                      onChange(i, { finePerDay: e.target.value })
                    }
                    disabled={!canManage || !r.isActive}
                    className="h-8 w-28 pl-8 text-sm"
                  />
                </div>
              </td>
              <td className="py-2 pr-2">
                <Input
                  type="number"
                  min={0}
                  max={365}
                  value={r.fineAfterDays}
                  onChange={(e) =>
                    onChange(i, {
                      fineAfterDays: Number(e.target.value) || 0,
                    })
                  }
                  disabled={!canManage || !r.isActive}
                  className="h-8 w-20 text-sm"
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CopyFromClassDialog({
  open,
  onOpenChange,
  branchId,
  targetClassId,
  academicYearId,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  branchId: string;
  targetClassId: string;
  academicYearId: string;
}) {
  const utils = trpc.useUtils();
  const classesQuery = trpc.class.listForBranch.useQuery({ branchId });
  const copy = trpc.feeStructure.copyFromClass.useMutation();
  const [sourceClassId, setSourceClassId] = React.useState("");

  React.useEffect(() => {
    if (open) setSourceClassId("");
  }, [open]);

  const eligible = (classesQuery.data ?? []).filter(
    (c) => c.id !== targetClassId,
  );

  async function handleCopy() {
    if (!sourceClassId) return;
    try {
      const res = await copy.mutateAsync({
        sourceClassId,
        targetClassId,
        academicYearId,
      });
      toast.success(`Copied ${res.copied} fee structure(s).`);
      onOpenChange(false);
      await utils.feeStructure.listForClass.invalidate({
        classId: targetClassId,
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Copy failed");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Copy from another class</DialogTitle>
          <DialogDescription>
            All active fee structures from the source class will be copied
            into this class for the current academic year. Existing
            structures with the same category will be overwritten.
          </DialogDescription>
        </DialogHeader>

        <Field label="Source class">
          <select
            value={sourceClassId}
            onChange={(e) => setSourceClassId(e.target.value)}
            className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
          >
            <option value="">Select a class…</option>
            {eligible.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>

        <DialogFooter className="-mx-4 -mb-4 px-4 py-3">
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={copy.isPending}
          >
            Cancel
          </Button>
          <Button
            variant="action"
            disabled={!sourceClassId || copy.isPending}
            onClick={handleCopy}
          >
            {copy.isPending && <Loader2 className="size-4 animate-spin" />}
            Copy
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CopyFromYearDialog({
  open,
  onOpenChange,
  classId,
  targetYearId,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  classId: string;
  targetYearId: string;
}) {
  // We don't currently expose a "list academic years" router, so rely on
  // listForClass over a previous year being something the user already
  // has in their head. A future iteration can swap this for a select.
  // For now: allow free-text year ID entry. (Most institutions only have
  // a couple of years, but we'll wait for a real yearList procedure to
  // make this prettier.)
  const utils = trpc.useUtils();
  const copy = trpc.feeStructure.copyFromPreviousYear.useMutation();
  const [sourceYearId, setSourceYearId] = React.useState("");

  React.useEffect(() => {
    if (open) setSourceYearId("");
  }, [open]);

  async function handleCopy() {
    if (!sourceYearId) return;
    try {
      const res = await copy.mutateAsync({
        classId,
        sourceAcademicYearId: sourceYearId,
        targetAcademicYearId: targetYearId,
      });
      toast.success(`Copied ${res.copied} fee structure(s) from last year.`);
      onOpenChange(false);
      await utils.feeStructure.listForClass.invalidate({ classId });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Copy failed");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Copy from previous year</DialogTitle>
          <DialogDescription>
            Brings last year&apos;s fees forward into this year for the
            selected class. Existing structures with the same category will
            be overwritten.
          </DialogDescription>
        </DialogHeader>

        <Field
          label="Source academic year ID"
          hint="Paste the prior year's ID. A picker lands with the academic-year admin UI."
        >
          <Input
            value={sourceYearId}
            onChange={(e) => setSourceYearId(e.target.value)}
            placeholder="aca_..."
          />
        </Field>

        <DialogFooter className="-mx-4 -mb-4 px-4 py-3">
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={copy.isPending}
          >
            Cancel
          </Button>
          <Button
            variant="action"
            disabled={!sourceYearId || copy.isPending}
            onClick={handleCopy}
          >
            {copy.isPending && <Loader2 className="size-4 animate-spin" />}
            Copy
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
