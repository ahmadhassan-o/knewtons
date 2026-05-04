// Withdraw a student. Captures a date (defaults to today) + a reason and
// calls tRPC student.withdraw. Used both from the student profile header
// and the student list's row menu.
"use client";
import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  withdrawalDate: z.string().min(1, "Pick a date"),
  reason: z.string().trim().min(1, "Reason is required").max(500),
});
type FormValues = z.input<typeof formSchema>;

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function StudentWithdrawDialog({
  open,
  onOpenChange,
  studentId,
  studentName,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  studentId: string;
  studentName: string;
  onSaved?: () => void | Promise<void>;
}) {
  const withdraw = trpc.student.withdraw.useMutation();

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { withdrawalDate: todayIso(), reason: "" },
  });

  React.useEffect(() => {
    if (open) form.reset({ withdrawalDate: todayIso(), reason: "" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function onSubmit(values: FormValues) {
    try {
      await withdraw.mutateAsync({
        id: studentId,
        reason: String(values.reason),
        withdrawalDate: new Date(String(values.withdrawalDate)),
      });
      toast.success(`${studentName} withdrawn.`);
      onOpenChange(false);
      await onSaved?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Withdrawal failed");
    }
  }

  const submitting = form.formState.isSubmitting || withdraw.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Withdraw {studentName}?</DialogTitle>
          <DialogDescription>
            The student stays in the database with a withdrawn status — fees,
            attendance, and history are preserved. You can reactivate them later
            from the profile.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-4">
          <Field
            label="Withdrawal date"
            error={form.formState.errors.withdrawalDate?.message}
          >
            <Input type="date" {...form.register("withdrawalDate")} />
          </Field>
          <Field label="Reason" error={form.formState.errors.reason?.message}>
            <textarea
              {...form.register("reason")}
              rows={3}
              className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
              placeholder="Why is the student leaving? (Family relocation, transferred, fee dispute, etc.)"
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
            variant="destructive"
            disabled={submitting}
            onClick={form.handleSubmit(onSubmit)}
          >
            {submitting && <Loader2 className="size-4 animate-spin" />}
            {submitting ? "Withdrawing…" : "Withdraw"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
