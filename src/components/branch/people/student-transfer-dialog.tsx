// Transfer a student from this branch to another active branch in the
// same institution. We exclude the current branch from the dropdown and
// only show active branches (deactivated branches can't take new
// admissions). Backend keeps a single canonical row per student and
// updates branch_id; the destination starts the student unassigned.
"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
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
import { Field } from "@/components/onboarding/field";

const formSchema = z.object({
  newBranchId: z.string().min(1, "Pick a branch"),
  reason: z.string().trim().max(500).optional(),
});
type FormValues = z.input<typeof formSchema>;

export function StudentTransferDialog({
  open,
  onOpenChange,
  studentId,
  studentName,
  currentBranchId,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  studentId: string;
  studentName: string;
  currentBranchId: string;
}) {
  const router = useRouter();
  const branchesQuery = trpc.branch.list.useQuery({ includeInactive: false });
  const transfer = trpc.student.transferBranch.useMutation();

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { newBranchId: "", reason: "" },
  });

  React.useEffect(() => {
    if (open) form.reset({ newBranchId: "", reason: "" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const eligible = (branchesQuery.data ?? []).filter(
    (r) => r.branch.id !== currentBranchId,
  );

  async function onSubmit(values: FormValues) {
    try {
      await transfer.mutateAsync({
        id: studentId,
        newBranchId: String(values.newBranchId),
        reason: values.reason ? String(values.reason) : undefined,
      });
      toast.success(`${studentName} transferred. They no longer appear on this branch.`);
      onOpenChange(false);
      // Bounce back to the current branch's student list — the student
      // is gone from this branch's view.
      router.push(`/b/${currentBranchId}/people/students`);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Transfer failed");
    }
  }

  const submitting = form.formState.isSubmitting || transfer.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Transfer {studentName}</DialogTitle>
          <DialogDescription>
            The student moves to the chosen branch. Their class and section
            assignment is cleared at the destination — assign them to a class
            once they arrive.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-4">
          <Field
            label="Destination branch"
            error={form.formState.errors.newBranchId?.message}
          >
            <select
              {...form.register("newBranchId")}
              className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
              disabled={branchesQuery.isLoading}
            >
              <option value="">
                {branchesQuery.isLoading ? "Loading…" : "Select a branch…"}
              </option>
              {eligible.map((r) => (
                <option key={r.branch.id} value={r.branch.id}>
                  {r.branch.name}
                  {r.branch.isHeadOffice ? " (Head Office)" : ""}
                </option>
              ))}
            </select>
            {!branchesQuery.isLoading && eligible.length === 0 && (
              <p className="mt-1 text-xs text-muted-foreground">
                No other active branches in this institution.
              </p>
            )}
          </Field>
          <Field
            label="Reason"
            hint="Optional"
            error={form.formState.errors.reason?.message}
          >
            <textarea
              {...form.register("reason")}
              rows={3}
              className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
              placeholder="Family moved, sibling at the other branch, etc."
            />
          </Field>
        </form>

        <DialogFooter className="-mx-4 -mb-4 px-4 py-3">
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            Cancel
          </Button>
          <Button
            variant="action"
            disabled={submitting || eligible.length === 0}
            onClick={form.handleSubmit(onSubmit)}
          >
            {submitting && <Loader2 className="size-4 animate-spin" />}
            {submitting ? "Transferring…" : "Transfer"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
