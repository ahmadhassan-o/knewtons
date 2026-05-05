// Add / edit concession dialog. Concessions are institution-wide, so we
// don't take a branch ID; the procedure scopes by current institution.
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

const TYPES = [
  { value: "sibling", label: "Sibling" },
  { value: "scholarship", label: "Scholarship" },
  { value: "staff_child", label: "Staff Child" },
  { value: "custom", label: "Custom" },
] as const;

const formSchema = z
  .object({
    name: z.string().trim().min(1, "Required").max(120),
    type: z.enum(["sibling", "scholarship", "staff_child", "custom"]),
    discountType: z.enum(["percentage", "fixed_amount"]),
    discountValue: z
      .union([z.string(), z.number()])
      .transform((v) => (v === "" || v == null ? "" : String(v))),
    appliesToCategories: z.array(z.string().trim().min(1)).optional(),
    isAutoApply: z.boolean().optional(),
  })
  .superRefine((val, ctx) => {
    const num = Number(val.discountValue);
    if (!Number.isFinite(num) || num <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Must be a positive number",
        path: ["discountValue"],
      });
      return;
    }
    if (val.discountType === "percentage" && num > 100) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Percentage can't exceed 100%",
        path: ["discountValue"],
      });
    }
  });

type FormValues = z.input<typeof formSchema>;

export type ConcessionDialogInitial = {
  id?: string;
  name?: string;
  type?: "sibling" | "scholarship" | "staff_child" | "custom";
  discountType?: "percentage" | "fixed_amount";
  discountValue?: string | number;
  appliesToCategories?: string[];
  isAutoApply?: boolean;
};

export function ConcessionDialog({
  open,
  onOpenChange,
  branchId,
  initial,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  branchId: string;
  initial?: ConcessionDialogInitial;
  onSaved?: () => void | Promise<void>;
}) {
  const isEdit = !!initial?.id;
  const utils = trpc.useUtils();
  const create = trpc.feeConcession.create.useMutation();
  const update = trpc.feeConcession.update.useMutation();

  // Categories from the branch we're acting in — concessions can apply
  // institution-wide but the picker is scoped to one branch's codes for
  // simplicity. (The user can leave it empty to apply to every code.)
  const categoriesQuery = trpc.feeCategory.list.useQuery({
    branchId,
    includeInactive: false,
  });

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: defaultsFrom(initial),
  });

  React.useEffect(() => {
    if (open) form.reset(defaultsFrom(initial));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial?.id]);

  const watchedType = form.watch("type");
  const watchedDiscountType = form.watch("discountType");
  const selected = (form.watch("appliesToCategories") ?? []) as string[];

  async function onSubmit(values: FormValues) {
    const num = Number(values.discountValue);
    try {
      if (isEdit && initial?.id) {
        await update.mutateAsync({
          id: initial.id,
          name: String(values.name),
          type: values.type,
          discountType: values.discountType,
          discountValue: num,
          appliesToCategories: values.appliesToCategories ?? [],
          isAutoApply:
            values.type === "sibling" ? !!values.isAutoApply : false,
        });
        toast.success("Concession updated.");
      } else {
        await create.mutateAsync({
          name: String(values.name),
          type: values.type,
          discountType: values.discountType,
          discountValue: num,
          appliesToCategories: values.appliesToCategories ?? [],
          isAutoApply:
            values.type === "sibling" ? !!values.isAutoApply : false,
        });
        toast.success("Concession added.");
      }
      onOpenChange(false);
      await utils.feeConcession.list.invalidate();
      await onSaved?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    }
  }

  function toggleCategory(code: string) {
    const set = new Set(selected);
    if (set.has(code)) set.delete(code);
    else set.add(code);
    form.setValue("appliesToCategories", Array.from(set));
  }

  const submitting =
    form.formState.isSubmitting || create.isPending || update.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? "Edit concession" : "Add concession"}
          </DialogTitle>
          <DialogDescription>
            Concessions are institution-wide. They can apply to all fee
            categories or be scoped to specific ones by code.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="grid gap-4 max-h-[65vh] overflow-y-auto pr-1"
        >
          <Field label="Name" error={form.formState.errors.name?.message}>
            <Input
              {...form.register("name")}
              placeholder="e.g. Sibling Discount"
            />
          </Field>

          <Field label="Type" error={form.formState.errors.type?.message}>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {TYPES.map((o) => (
                <label
                  key={o.value}
                  className={cn(
                    "cursor-pointer rounded-lg border px-3 py-2 text-center text-xs font-medium transition",
                    watchedType === o.value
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

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Discount type"
              error={form.formState.errors.discountType?.message}
            >
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { value: "percentage", label: "Percentage" },
                  { value: "fixed_amount", label: "Fixed amount" },
                ].map((o) => (
                  <label
                    key={o.value}
                    className={cn(
                      "cursor-pointer rounded-lg border px-3 py-2 text-center text-xs font-medium transition",
                      watchedDiscountType === o.value
                        ? "border-primary-600 bg-primary-50 text-primary-700"
                        : "border-border-soft bg-card text-muted-foreground hover:border-primary-200",
                    )}
                  >
                    <input
                      type="radio"
                      value={o.value}
                      {...form.register("discountType")}
                      className="sr-only"
                    />
                    {o.label}
                  </label>
                ))}
              </div>
            </Field>
            <Field
              label="Discount value"
              error={
                form.formState.errors.discountValue?.message as
                  | string
                  | undefined
              }
            >
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted-foreground">
                  {watchedDiscountType === "percentage" ? "%" : "Rs"}
                </span>
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  {...form.register("discountValue")}
                  placeholder={
                    watchedDiscountType === "percentage" ? "10" : "5000"
                  }
                  className="pl-9"
                />
              </div>
            </Field>
          </div>

          <Field
            label="Applies to categories"
            hint="Empty = applies to all"
          >
            <div className="flex flex-wrap gap-1.5">
              {(categoriesQuery.data ?? []).map((c) => {
                const code = c.code;
                const active = selected.includes(code);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => toggleCategory(code)}
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-xs font-medium transition",
                      active
                        ? "border-primary-600 bg-primary-100 text-primary-700"
                        : "border-border-soft bg-card text-muted-foreground hover:border-primary-200",
                    )}
                  >
                    {c.name}{" "}
                    <span className="ml-1 font-mono text-[10px] opacity-70">
                      {code}
                    </span>
                  </button>
                );
              })}
              {(categoriesQuery.data ?? []).length === 0 && (
                <p className="text-xs text-muted-foreground">
                  No categories yet — concession will apply to every
                  category once you add one.
                </p>
              )}
            </div>
          </Field>

          {watchedType === "sibling" && (
            <label className="flex items-start gap-3 rounded-lg border border-border-soft bg-background-subtle/40 p-3">
              <input
                type="checkbox"
                {...form.register("isAutoApply")}
                className="mt-0.5 size-4 rounded border-input accent-primary-600"
              />
              <div>
                <p className="text-sm font-medium text-foreground">
                  Auto-apply for sibling discount
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Applied automatically when a 2nd or later child enrolls
                  with a guardian already in the system.
                </p>
              </div>
            </label>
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
            variant="action"
            disabled={submitting}
            onClick={form.handleSubmit(onSubmit)}
          >
            {submitting && <Loader2 className="size-4 animate-spin" />}
            {submitting
              ? "Saving…"
              : isEdit
                ? "Save changes"
                : "Add concession"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function defaultsFrom(initial?: ConcessionDialogInitial): FormValues {
  return {
    name: initial?.name ?? "",
    type: initial?.type ?? "sibling",
    discountType: initial?.discountType ?? "percentage",
    discountValue:
      initial?.discountValue !== undefined
        ? String(initial.discountValue)
        : "",
    appliesToCategories: initial?.appliesToCategories ?? [],
    isAutoApply: initial?.isAutoApply ?? false,
  };
}
