// Apply-template-to-class dialog. Picks branch + class + academic year,
// previews the fee lines that will be inserted, and surfaces the
// router's "missing categories" error inline so the owner can fix it
// before retrying.
"use client";
import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Loader2, AlertTriangle } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { formatPKR } from "@/lib/format";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field } from "@/components/onboarding/field";

export function ApplyDialog({
  open,
  onOpenChange,
  templateId,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  templateId: string;
}) {
  const detail = trpc.feeTemplate.getById.useQuery(
    { id: templateId },
    { enabled: open },
  );
  const branchList = trpc.branch.list.useQuery(undefined, { enabled: open });
  const apply = trpc.feeTemplate.applyToClass.useMutation();

  const [branchId, setBranchId] = React.useState<string>("");
  const [classId, setClassId] = React.useState<string>("");
  const [yearId, setYearId] = React.useState<string>("");
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const classes = trpc.class.listForBranch.useQuery(
    { branchId },
    { enabled: open && !!branchId },
  );

  const yearOptions = trpc.institution.listAcademicYears.useQuery(undefined, {
    enabled: open,
  });

  React.useEffect(() => {
    if (open) {
      setBranchId("");
      setClassId("");
      setYearId("");
      setErrorMsg(null);
    }
  }, [open]);

  React.useEffect(() => {
    setClassId("");
  }, [branchId]);

  React.useEffect(() => {
    if (open && !yearId && yearOptions.data?.length) {
      const active =
        yearOptions.data.find((y) => y.isActive) ?? yearOptions.data[0];
      setYearId(active.id);
    }
  }, [open, yearId, yearOptions.data]);

  const branchOptions = (branchList.data ?? []).map((r) => r.branch);
  const classOptions = classes.data ?? [];

  async function onApply() {
    setErrorMsg(null);
    try {
      const result = await apply.mutateAsync({
        templateId,
        branchId,
        classId,
        academicYearId: yearId,
      });
      toast.success(`Applied — ${result.created} fee lines created.`);
      onOpenChange(false);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Could not apply template.";
      setErrorMsg(msg);
    }
  }

  const canSubmit = !!branchId && !!classId && !!yearId && !apply.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Apply template to class</DialogTitle>
          <DialogDescription>
            {detail.data?.template.name
              ? `Apply "${detail.data.template.name}" — replaces any existing fee structure for the chosen class + year.`
              : "Apply this template to a branch class — it replaces existing structures for that class + year."}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Branch">
            <select
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm"
              disabled={branchList.isLoading}
            >
              <option value="">Select…</option>
              {branchOptions.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Class">
            <select
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
              className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm"
              disabled={!branchId || classes.isLoading}
            >
              <option value="">
                {!branchId ? "Pick branch first" : "Select…"}
              </option>
              {classOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Academic year">
            <select
              value={yearId}
              onChange={(e) => setYearId(e.target.value)}
              className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm"
              disabled={yearOptions.isLoading || !yearOptions.data?.length}
            >
              {yearOptions.data?.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name}
                  {y.isActive ? " (current)" : ""}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="rounded-lg border border-border-soft bg-background-subtle p-3">
          <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
            Preview · {detail.data?.lines.length ?? 0} fee lines
          </p>
          {detail.isLoading ? (
            <p className="mt-2 text-sm text-muted-foreground">Loading…</p>
          ) : (
            <ul className="mt-2 grid gap-1.5 text-sm">
              {detail.data?.lines.map((l) => (
                <li
                  key={l.id}
                  className="flex items-center justify-between rounded bg-card px-2.5 py-1.5"
                >
                  <span className="font-mono text-xs font-semibold text-primary-700">
                    {l.feeCategoryCode}
                  </span>
                  <span className="tabular-nums text-foreground">
                    {formatPKR(Number(l.amount))}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger-bg/40 p-3 text-sm text-danger-fg">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <div className="flex-1">
              <p className="font-medium">Could not apply</p>
              <p className="mt-1 text-xs">{errorMsg}</p>
              {branchId && (
                <Link
                  href={`/branches/${branchId}/summary`}
                  className="mt-2 inline-block text-xs font-semibold underline"
                  onClick={() => onOpenChange(false)}
                >
                  Go to branch settings →
                </Link>
              )}
            </div>
          </div>
        )}

        <DialogFooter className="-mx-5 -mb-5 border-t border-border-soft px-5 py-3">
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
            onClick={onApply}
            disabled={!canSubmit}
            type="button"
          >
            {apply.isPending && <Loader2 className="size-4 animate-spin" />}
            Apply
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

