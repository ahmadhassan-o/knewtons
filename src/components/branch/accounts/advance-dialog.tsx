// Give advance ("peshgi") dialog. Records a new advance with total +
// monthly_deduction + started_month. The salary generator picks the
// oldest active advance with remaining > 0 and started_month <=
// pay_month, deducting up to monthlyDeduction each month until cleared.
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

const formSchema = z
  .object({
    staffId: z.string().min(1, "Pick a staff member"),
    totalAmount: z.coerce.number().positive("Must be > 0"),
    monthlyDeduction: z.coerce.number().positive("Must be > 0"),
    startedMonth: z
      .string()
      .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Expected YYYY-MM"),
    reason: z.string().trim().max(500).optional(),
  })
  .refine((v) => v.monthlyDeduction <= v.totalAmount, {
    message: "Monthly deduction can't exceed total",
    path: ["monthlyDeduction"],
  });

type FormValues = z.input<typeof formSchema>;

export function AdvanceDialog({
  open,
  onOpenChange,
  branchId,
  staffOptions,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  branchId: string;
  staffOptions: { id: string; firstName: string; lastName: string }[];
}) {
  const utils = trpc.useUtils();
  const create = trpc.salary.advanceCreate.useMutation();

  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      staffId: "",
      totalAmount: 0 as number,
      monthlyDeduction: 0 as number,
      startedMonth: currentMonth,
      reason: "",
    },
  });

  React.useEffect(() => {
    if (open) {
      form.reset({
        staffId: "",
        totalAmount: 0 as number,
        monthlyDeduction: 0 as number,
        startedMonth: currentMonth,
        reason: "",
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function onSubmit(values: FormValues) {
    try {
      await create.mutateAsync({
        staffId: values.staffId,
        totalAmount: Number(values.totalAmount),
        monthlyDeduction: Number(values.monthlyDeduction),
        startedMonth: values.startedMonth,
        reason: values.reason?.trim() || undefined,
      });
      toast.success("Advance recorded.");
      await utils.salary.advanceList.invalidate({ branchId });
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Give advance (peshgi)</DialogTitle>
          <DialogDescription>
            The advance auto-deducts up to the monthly amount in each generated
            payslip until cleared.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="grid gap-3 sm:grid-cols-2"
        >
          <div className="sm:col-span-2">
            <Field label="Staff" error={form.formState.errors.staffId?.message}>
              <select
                {...form.register("staffId")}
                className="block h-9 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground"
              >
                <option value="">Select staff</option>
                {staffOptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.firstName} {s.lastName}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <Field label="Total amount (Rs)" error={form.formState.errors.totalAmount?.message}>
            <Input type="number" step="0.01" min="0.01" {...form.register("totalAmount")} />
          </Field>
          <Field
            label="Monthly deduction (Rs)"
            error={form.formState.errors.monthlyDeduction?.message}
          >
            <Input type="number" step="0.01" min="0.01" {...form.register("monthlyDeduction")} />
          </Field>

          <Field
            label="Starts in month (YYYY-MM)"
            error={form.formState.errors.startedMonth?.message}
          >
            <Input type="month" {...form.register("startedMonth")} />
          </Field>

          <div className="sm:col-span-2">
            <Field label="Reason / note">
              <Input placeholder="Optional" {...form.register("reason")} />
            </Field>
          </div>

          <DialogFooter className="sm:col-span-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={create.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" variant="action" disabled={create.isPending}>
              {create.isPending && <Loader2 className="size-4 animate-spin" />}
              Record advance
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
