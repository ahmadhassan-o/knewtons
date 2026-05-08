// Record payment dialog. Defaults amount to the outstanding balance.
// Method-specific required fields: cheque/bank_transfer need bank,
// cheque/bank_transfer/online_kuickpay/card need a reference.
"use client";
import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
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

const METHODS = [
  { value: "cash", label: "Cash" },
  { value: "cheque", label: "Cheque" },
  { value: "bank_transfer", label: "Bank Transfer" },
  { value: "online_kuickpay", label: "KuickPay" },
  { value: "card", label: "Card" },
  { value: "other", label: "Other" },
] as const;

const formSchema = z
  .object({
    amount: z
      .union([z.string(), z.number()])
      .transform((v) => String(v))
      .refine((v) => Number.isFinite(Number(v)) && Number(v) > 0, {
        message: "Must be a positive number",
      }),
    paymentDate: z.string().min(1, "Required"),
    method: z.enum([
      "cash",
      "cheque",
      "bank_transfer",
      "online_kuickpay",
      "card",
      "other",
    ]),
    referenceNumber: z.string().trim().max(80).optional(),
    bankName: z.string().trim().max(80).optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .superRefine((val, ctx) => {
    const requiresReference = ["cheque", "bank_transfer", "online_kuickpay", "card"];
    const requiresBank = ["cheque", "bank_transfer"];
    if (
      requiresReference.includes(val.method) &&
      !val.referenceNumber?.trim()
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Required for this method",
        path: ["referenceNumber"],
      });
    }
    if (requiresBank.includes(val.method) && !val.bankName?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Required for this method",
        path: ["bankName"],
      });
    }
  });

type FormValues = z.input<typeof formSchema>;

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function RecordPaymentDialog({
  open,
  onOpenChange,
  voucherId,
  installmentId,
  outstanding,
  onRecorded,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  voucherId: string;
  // When supplied, the payment is applied against this specific
  // installment row instead of the parent voucher. Required for
  // college installment-plan vouchers.
  installmentId?: string;
  outstanding: number;
  onRecorded?: () => void | Promise<void>;
}) {
  const utils = trpc.useUtils();
  const record = trpc.payment.record.useMutation();

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      amount: outstanding > 0 ? String(outstanding) : "",
      paymentDate: todayIso(),
      method: "cash",
      referenceNumber: "",
      bankName: "",
      notes: "",
    },
  });

  React.useEffect(() => {
    if (open) {
      form.reset({
        amount: outstanding > 0 ? String(outstanding) : "",
        paymentDate: todayIso(),
        method: "cash",
        referenceNumber: "",
        bankName: "",
        notes: "",
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, outstanding]);

  const watchedMethod = form.watch("method");

  async function onSubmit(values: FormValues) {
    try {
      await record.mutateAsync({
        voucherId,
        installmentId: installmentId ?? undefined,
        amount: Number(values.amount),
        paymentDate: new Date(String(values.paymentDate)),
        method: values.method,
        referenceNumber: values.referenceNumber
          ? String(values.referenceNumber)
          : undefined,
        bankName: values.bankName ? String(values.bankName) : undefined,
        notes: values.notes ? String(values.notes) : undefined,
      });
      toast.success("Payment recorded.");
      onOpenChange(false);
      await utils.voucher.getById.invalidate({ id: voucherId });
      await utils.voucher.list.invalidate();
      await utils.payment.listRecent.invalidate();
      await onRecorded?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Recording failed");
    }
  }

  const submitting = form.formState.isSubmitting || record.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Record payment</DialogTitle>
          <DialogDescription>
            Record what was received. Defaults to the outstanding balance.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Amount (Rs)"
              error={
                form.formState.errors.amount?.message as string | undefined
              }
            >
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted-foreground">
                  Rs
                </span>
                <Input
                  type="number"
                  step="0.01"
                  min={0}
                  {...form.register("amount")}
                  className="pl-9"
                />
              </div>
            </Field>
            <Field
              label="Payment date"
              error={form.formState.errors.paymentDate?.message}
            >
              <Input type="date" {...form.register("paymentDate")} />
            </Field>
          </div>

          <Field label="Method" error={form.formState.errors.method?.message}>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {METHODS.map((o) => (
                <label
                  key={o.value}
                  className={cn(
                    "cursor-pointer rounded-lg border px-3 py-2 text-center text-xs font-medium transition",
                    watchedMethod === o.value
                      ? "border-primary-600 bg-primary-50 text-primary-700"
                      : "border-border-soft bg-card text-muted-foreground hover:border-primary-200",
                  )}
                >
                  <input
                    type="radio"
                    value={o.value}
                    {...form.register("method")}
                    className="sr-only"
                  />
                  {o.label}
                </label>
              ))}
            </div>
          </Field>

          {(watchedMethod === "cheque" ||
            watchedMethod === "bank_transfer" ||
            watchedMethod === "online_kuickpay" ||
            watchedMethod === "card") && (
            <Field
              label={
                watchedMethod === "cheque"
                  ? "Cheque number"
                  : watchedMethod === "bank_transfer"
                    ? "Transaction ID"
                    : watchedMethod === "online_kuickpay"
                      ? "PSID / transaction ID"
                      : "Auth code"
              }
              error={form.formState.errors.referenceNumber?.message}
            >
              <Input
                {...form.register("referenceNumber")}
                placeholder="Reference number"
              />
            </Field>
          )}

          {(watchedMethod === "cheque" ||
            watchedMethod === "bank_transfer") && (
            <Field
              label="Bank name"
              error={form.formState.errors.bankName?.message}
            >
              <Input {...form.register("bankName")} placeholder="HBL, MCB…" />
            </Field>
          )}

          <Field
            label="Notes"
            hint="Optional"
            error={form.formState.errors.notes?.message}
          >
            <textarea
              {...form.register("notes")}
              rows={2}
              className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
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
            disabled={submitting}
            onClick={form.handleSubmit(onSubmit)}
          >
            {submitting && <Loader2 className="size-4 animate-spin" />}
            Record payment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
