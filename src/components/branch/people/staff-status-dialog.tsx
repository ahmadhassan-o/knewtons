// Change a staff member's employment status. Resigned or terminated staff
// also lose institution access — handled in the backend procedure.
"use client";
import * as React from "react";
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

type EmploymentStatus = "active" | "on_leave" | "resigned" | "terminated";

const STATUS_LABELS: Record<EmploymentStatus, string> = {
  active: "Active",
  on_leave: "On leave",
  resigned: "Resigned",
  terminated: "Terminated",
};

const formSchema = z.object({
  status: z.enum(["active", "on_leave", "resigned", "terminated"]),
  reason: z.string().trim().max(500).optional(),
});
type FormValues = z.input<typeof formSchema>;

export function StaffStatusDialog({
  open,
  onOpenChange,
  staffId,
  staffName,
  currentStatus,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  staffId: string;
  staffName: string;
  currentStatus: EmploymentStatus;
  onSaved?: () => void | Promise<void>;
}) {
  const utils = trpc.useUtils();
  const change = trpc.staff.changeStatus.useMutation();

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { status: currentStatus, reason: "" },
  });

  React.useEffect(() => {
    if (open) form.reset({ status: currentStatus, reason: "" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, currentStatus]);

  async function onSubmit(values: FormValues) {
    try {
      await change.mutateAsync({
        id: staffId,
        status: values.status,
      });
      toast.success(`${staffName} → ${STATUS_LABELS[values.status]}.`);
      onOpenChange(false);
      await utils.staff.list.invalidate();
      await utils.staff.getById.invalidate({ id: staffId });
      await onSaved?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Change failed");
    }
  }

  const submitting = form.formState.isSubmitting || change.isPending;
  const watched = form.watch("status");
  const isExit = watched === "resigned" || watched === "terminated";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Change status — {staffName}</DialogTitle>
          <DialogDescription>
            Active staff appear in the directory. Resigned or terminated staff
            also lose institution access immediately.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-4">
          <Field
            label="New status"
            error={form.formState.errors.status?.message}
          >
            <select
              {...form.register("status")}
              className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
            >
              {(
                ["active", "on_leave", "resigned", "terminated"] as const
              ).map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label="Reason"
            hint="Optional — for your records"
            error={form.formState.errors.reason?.message}
          >
            <textarea
              {...form.register("reason")}
              rows={3}
              className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
              placeholder="e.g. Maternity leave from 1 March, returning June 2026"
            />
          </Field>
          {isExit && (
            <p className="rounded-lg border border-warning/30 bg-warning-bg px-3 py-2 text-xs text-warning-fg">
              {staffName} will lose access to this institution after this
              change. Their historical records (attendance, results, etc.)
              remain intact.
            </p>
          )}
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
            variant={isExit ? "destructive" : "action"}
            disabled={submitting}
            onClick={form.handleSubmit(onSubmit)}
          >
            {submitting && <Loader2 className="size-4 animate-spin" />}
            {submitting ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
