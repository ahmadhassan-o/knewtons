// Transfer a staff member from this branch to another active branch in the
// same institution. Calls tRPC staff.transferBranch which keeps a single
// canonical row per staff member.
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

export function StaffTransferDialog({
  open,
  onOpenChange,
  staffId,
  staffName,
  currentBranchId,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  staffId: string;
  staffName: string;
  currentBranchId: string;
}) {
  const router = useRouter();
  const branchesQuery = trpc.branch.list.useQuery({ includeInactive: false });
  const transfer = trpc.staff.transferBranch.useMutation();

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
        id: staffId,
        newBranchId: String(values.newBranchId),
      });
      toast.success(
        `${staffName} transferred. They no longer appear on this branch.`,
      );
      onOpenChange(false);
      router.push(`/b/${currentBranchId}/people/staff`);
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
          <DialogTitle>Transfer {staffName}</DialogTitle>
          <DialogDescription>
            The staff member moves to the chosen branch. Class teaching
            assignments at this branch are detached.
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
              placeholder="Promotion, role change, branch shortfall…"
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
