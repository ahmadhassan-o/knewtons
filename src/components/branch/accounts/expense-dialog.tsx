// Record / edit expense dialog. When the institution has approval
// required ON, the create path lands the row in 'pending' status (the
// info chip in the form makes this clear). Approved rows are read-only
// — edits are blocked server-side via expense.update and surfaced here
// by hiding the trigger in the parent component.
"use client";
import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Loader2, ShieldAlert } from "lucide-react";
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
  categoryId: z.string().min(1, "Category required"),
  amount: z.coerce.number({ message: "Amount required" }).positive("Must be > 0"),
  expenseDate: z.string().min(1, "Date required"),
  vendor: z.string().trim().max(160).optional(),
  description: z.string().trim().max(2000).optional(),
  paymentMethod: z.enum(["cash", "bank_transfer", "cheque", "other"]),
  referenceNo: z.string().trim().max(80).optional(),
});

type FormValues = z.input<typeof formSchema>;

export type ExpenseDialogInitial = {
  id: string;
  categoryId: string;
  amount: string;
  expenseDate: string;
  vendor: string | null;
  description: string | null;
  paymentMethod: "cash" | "bank_transfer" | "cheque" | "other";
  referenceNo: string | null;
};

export function ExpenseDialog({
  open,
  onOpenChange,
  branchId,
  approvalRequired,
  initial,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  branchId: string;
  approvalRequired: boolean;
  initial?: ExpenseDialogInitial;
}) {
  const utils = trpc.useUtils();
  const categoriesQuery = trpc.expense.categoryList.useQuery({ branchId });
  const create = trpc.expense.create.useMutation();
  const update = trpc.expense.update.useMutation();

  const today = new Date().toISOString().slice(0, 10);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      categoryId: initial?.categoryId ?? "",
      amount: initial ? Number(initial.amount) : "" as unknown as number,
      expenseDate: initial?.expenseDate ?? today,
      vendor: initial?.vendor ?? "",
      description: initial?.description ?? "",
      paymentMethod: initial?.paymentMethod ?? "cash",
      referenceNo: initial?.referenceNo ?? "",
    },
  });

  React.useEffect(() => {
    if (open) {
      form.reset({
        categoryId: initial?.categoryId ?? "",
        amount: initial ? Number(initial.amount) : ("" as unknown as number),
        expenseDate: initial?.expenseDate ?? today,
        vendor: initial?.vendor ?? "",
        description: initial?.description ?? "",
        paymentMethod: initial?.paymentMethod ?? "cash",
        referenceNo: initial?.referenceNo ?? "",
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial]);

  const submitting = create.isPending || update.isPending;

  async function onSubmit(values: FormValues) {
    try {
      if (initial) {
        await update.mutateAsync({
          id: initial.id,
          categoryId: values.categoryId,
          amount: Number(values.amount),
          expenseDate: values.expenseDate,
          vendor: values.vendor || null,
          description: values.description || null,
          paymentMethod: values.paymentMethod,
          referenceNo: values.referenceNo || null,
        });
        toast.success("Expense updated.");
      } else {
        await create.mutateAsync({
          branchId,
          categoryId: values.categoryId,
          amount: Number(values.amount),
          expenseDate: values.expenseDate,
          vendor: values.vendor || undefined,
          description: values.description || undefined,
          paymentMethod: values.paymentMethod,
          referenceNo: values.referenceNo || undefined,
        });
        toast.success(
          approvalRequired
            ? "Expense submitted for approval."
            : "Expense recorded.",
        );
      }
      await utils.expense.list.invalidate({ branchId });
      await utils.expense.summary.invalidate();
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  const activeCategories = (categoriesQuery.data ?? []).filter(
    (c) => c.isActive || c.id === initial?.categoryId,
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>{initial ? "Edit expense" : "Record expense"}</DialogTitle>
          <DialogDescription>
            {initial
              ? "Update the details below."
              : approvalRequired
                ? "This expense will be submitted for owner approval."
                : "Recorded immediately. Approval is off for this institution."}
          </DialogDescription>
        </DialogHeader>

        {approvalRequired && !initial && (
          <div className="flex items-start gap-2 rounded-md bg-warning-bg px-3 py-2 text-xs text-warning-fg">
            <ShieldAlert className="mt-0.5 size-4 shrink-0" />
            <span>
              Approval required — the expense will sit as <b>Pending</b> until
              the owner approves it.
            </span>
          </div>
        )}

        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="grid gap-3 sm:grid-cols-2"
        >
          <div className="sm:col-span-2">
            <Field label="Category" error={form.formState.errors.categoryId?.message}>
              <select
                {...form.register("categoryId")}
                className="block h-9 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground"
              >
                <option value="">Select a category</option>
                {activeCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <Field label="Amount (Rs)" error={form.formState.errors.amount?.message}>
            <Input
              type="number"
              step="0.01"
              min="0.01"
              {...form.register("amount")}
            />
          </Field>

          <Field
            label="Expense date"
            error={form.formState.errors.expenseDate?.message}
          >
            <Input type="date" {...form.register("expenseDate")} />
          </Field>

          <Field
            label="Payment method"
            error={form.formState.errors.paymentMethod?.message}
          >
            <select
              {...form.register("paymentMethod")}
              className="block h-9 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground"
            >
              <option value="cash">Cash</option>
              <option value="bank_transfer">Bank transfer</option>
              <option value="cheque">Cheque</option>
              <option value="other">Other</option>
            </select>
          </Field>

          <Field label="Reference no.">
            <Input placeholder="Cheque / txn ref" {...form.register("referenceNo")} />
          </Field>

          <Field label="Vendor">
            <Input placeholder="Optional" {...form.register("vendor")} />
          </Field>

          <div className="sm:col-span-2">
            <Field label="Description">
              <Input
                placeholder="Optional note"
                {...form.register("description")}
              />
            </Field>
          </div>

          <DialogFooter className="sm:col-span-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" variant="action" disabled={submitting}>
              {submitting && <Loader2 className="size-4 animate-spin" />}
              {initial ? "Save changes" : approvalRequired ? "Submit for approval" : "Record expense"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
