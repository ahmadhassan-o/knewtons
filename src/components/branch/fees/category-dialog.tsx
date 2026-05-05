// Add / edit fee category dialog. Code is auto-uppercased; uniqueness is
// enforced server-side and surfaced via the mutation error.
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

const TYPE_OPTIONS = [
  { value: "monthly", label: "Monthly" },
  { value: "one_time", label: "One-time" },
  { value: "term", label: "Term" },
  { value: "annual", label: "Annual" },
] as const;

const formSchema = z.object({
  name: z.string().trim().min(1, "Required").max(80),
  code: z
    .string()
    .trim()
    .min(2, "At least 2 characters")
    .max(40)
    .regex(/^[A-Za-z0-9_]+$/, "Letters, digits, underscore only"),
  type: z.enum(["monthly", "one_time", "term", "annual"]),
  defaultAmount: z
    .union([z.string(), z.number(), z.literal("")])
    .optional()
    .transform((v) => (v === "" || v == null ? "" : String(v))),
});

type FormValues = z.input<typeof formSchema>;

export type CategoryDialogInitial = {
  id?: string;
  name?: string;
  code?: string;
  type?: "monthly" | "one_time" | "term" | "annual";
  defaultAmount?: string | null;
};

export function CategoryDialog({
  open,
  onOpenChange,
  branchId,
  initial,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  branchId: string;
  initial?: CategoryDialogInitial;
  onSaved?: () => void | Promise<void>;
}) {
  const isEdit = !!initial?.id;
  const utils = trpc.useUtils();
  const create = trpc.feeCategory.create.useMutation();
  const update = trpc.feeCategory.update.useMutation();

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: defaultsFrom(initial),
  });

  React.useEffect(() => {
    if (open) form.reset(defaultsFrom(initial));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial?.id]);

  async function onSubmit(values: FormValues) {
    const amount =
      values.defaultAmount && values.defaultAmount !== ""
        ? Number(values.defaultAmount)
        : undefined;
    if (amount !== undefined && !Number.isFinite(amount)) {
      toast.error("Default amount must be a number");
      return;
    }

    try {
      if (isEdit && initial?.id) {
        await update.mutateAsync({
          id: initial.id,
          name: String(values.name),
          code: String(values.code),
          type: values.type,
          defaultAmount: amount === undefined ? null : amount,
        });
        toast.success("Category updated.");
      } else {
        await create.mutateAsync({
          branchId,
          name: String(values.name),
          code: String(values.code),
          type: values.type,
          defaultAmount: amount,
        });
        toast.success("Category added.");
      }
      onOpenChange(false);
      await utils.feeCategory.list.invalidate({ branchId });
      await onSaved?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    }
  }

  const submitting =
    form.formState.isSubmitting || create.isPending || update.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? "Edit fee category" : "Add fee category"}
          </DialogTitle>
          <DialogDescription>
            Categories define what types of fees you charge. Codes are
            uppercased automatically and must be unique in this branch.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-4">
          <Field label="Name" error={form.formState.errors.name?.message}>
            <Input
              {...form.register("name")}
              placeholder="e.g. Tuition"
            />
          </Field>
          <Field
            label="Code"
            hint="Letters / digits / underscore"
            error={form.formState.errors.code?.message}
          >
            <Input
              {...form.register("code")}
              placeholder="e.g. TUITION"
              onChange={(e) => {
                form.setValue(
                  "code",
                  e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ""),
                );
              }}
            />
          </Field>
          <Field label="Type" error={form.formState.errors.type?.message}>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {TYPE_OPTIONS.map((o) => (
                <label
                  key={o.value}
                  className={cn(
                    "cursor-pointer rounded-lg border px-3 py-2 text-center text-xs font-medium transition",
                    form.watch("type") === o.value
                      ? "border-primary-600 bg-primary-50 text-primary-700"
                      : "border-border-soft bg-card text-muted-foreground hover:border-primary-200",
                  )}
                >
                  <input
                    type="radio"
                    value={o.value}
                    {...form.register("type")}
                    className="sr-only"
                  />
                  {o.label}
                </label>
              ))}
            </div>
          </Field>
          <Field
            label="Default amount"
            hint="Optional — used when creating fee structures"
            error={
              form.formState.errors.defaultAmount?.message as
                | string
                | undefined
            }
          >
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted-foreground">
                Rs
              </span>
              <Input
                type="number"
                min={0}
                step="0.01"
                {...form.register("defaultAmount")}
                placeholder="5500"
                className="pl-9"
              />
            </div>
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
            {submitting ? "Saving…" : isEdit ? "Save changes" : "Add category"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function defaultsFrom(initial?: CategoryDialogInitial): FormValues {
  return {
    name: initial?.name ?? "",
    code: initial?.code ?? "",
    type: initial?.type ?? "monthly",
    defaultAmount: initial?.defaultAmount ?? "",
  };
}
