// Create / edit dialog for a fee template. Lines are editable inline as
// repeatable rows with a remove button per row (collapsible
// fine-related fields stay hidden behind a per-row "Advanced" toggle to
// keep the form approachable).
"use client";
import * as React from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Loader2, Plus, Trash2, ChevronDown, ChevronRight } from "lucide-react";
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

const LEVEL_OPTIONS = [
  { value: "pre-school", label: "Pre-school" },
  { value: "primary", label: "Primary" },
  { value: "middle", label: "Middle" },
  { value: "secondary", label: "Secondary" },
  { value: "college", label: "College" },
];

// Form schema. .trim() etc are deliberately kept out so react-hook-form
// resolver type inference produces a clean object (no Zod transform
// outputs). Coercion + uppercasing happen in onSubmit.
const formSchema = z.object({
  name: z.string().min(1, "Required").max(80),
  description: z.string().max(500),
  targetClassLevels: z.array(z.string()),
  lines: z
    .array(
      z.object({
        feeCategoryCode: z
          .string()
          .min(2, "Required")
          .max(40)
          .regex(/^[A-Z0-9_]+$/i, "Uppercase letters, digits, underscore only"),
        amount: z.number().nonnegative().max(99_999_999),
        dueDayOfMonth: z.number().int().min(1).max(31),
        finePerDay: z.number().nonnegative().max(99_999_999),
        fineAfterDays: z.number().int().min(0).max(365),
      }),
    )
    .min(1, "Add at least one line")
    .max(50),
});

type FormValues = z.infer<typeof formSchema>;

export function TemplateDialog({
  open,
  onOpenChange,
  templateId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  templateId: string | null;
  onSaved: () => Promise<void> | void;
}) {
  const isEdit = !!templateId;
  const create = trpc.feeTemplate.create.useMutation();
  const update = trpc.feeTemplate.update.useMutation();
  const detail = trpc.feeTemplate.getById.useQuery(
    { id: templateId ?? "" },
    { enabled: open && !!templateId },
  );

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      description: "",
      targetClassLevels: [],
      lines: [
        {
          feeCategoryCode: "TUITION",
          amount: 0,
          dueDayOfMonth: 10,
          finePerDay: 0,
          fineAfterDays: 7,
        },
      ],
    },
  });
  const { fields, append, remove } = useFieldArray({ control, name: "lines" });

  React.useEffect(() => {
    if (!open) return;
    if (isEdit && detail.data) {
      reset({
        name: detail.data.template.name,
        description: detail.data.template.description ?? "",
        targetClassLevels: detail.data.template.targetClassLevels,
        lines: detail.data.lines.map((l) => ({
          feeCategoryCode: l.feeCategoryCode,
          amount: Number(l.amount),
          dueDayOfMonth: l.dueDayOfMonth,
          finePerDay: Number(l.finePerDay),
          fineAfterDays: l.fineAfterDays,
        })),
      });
    } else if (!isEdit) {
      reset({
        name: "",
        description: "",
        targetClassLevels: [],
        lines: [
          {
            feeCategoryCode: "TUITION",
            amount: 0,
            dueDayOfMonth: 10,
            finePerDay: 0,
            fineAfterDays: 7,
          },
        ],
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isEdit, detail.data?.template.id]);

  const watchedLevels = watch("targetClassLevels");

  function toggleLevel(value: string) {
    const cur = watchedLevels ?? [];
    const next = cur.includes(value)
      ? cur.filter((v) => v !== value)
      : [...cur, value];
    setValue("targetClassLevels", next, { shouldDirty: true });
  }

  async function onSubmit(values: FormValues) {
    try {
      const lines = values.lines.map((l, idx) => ({
        feeCategoryCode: l.feeCategoryCode.toUpperCase(),
        amount: l.amount,
        dueDayOfMonth: l.dueDayOfMonth,
        finePerDay: l.finePerDay,
        fineAfterDays: l.fineAfterDays,
        displayOrder: idx,
      }));
      if (isEdit && templateId) {
        await update.mutateAsync({
          id: templateId,
          name: values.name,
          description: values.description || null,
          targetClassLevels: values.targetClassLevels,
          lines,
        });
        toast.success("Template updated.");
      } else {
        await create.mutateAsync({
          name: values.name,
          description: values.description || undefined,
          targetClassLevels: values.targetClassLevels,
          lines,
        });
        toast.success("Template created.");
      }
      onOpenChange(false);
      await onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save template.");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit template" : "New fee template"}</DialogTitle>
          <DialogDescription>
            Fee lines reference categories by code (e.g. TUITION). Each branch
            must own a category with the same code for the template to apply.
          </DialogDescription>
        </DialogHeader>

        {isEdit && detail.isLoading ? (
          <div className="py-10 text-center text-sm text-muted-foreground">
            Loading…
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4">
            <Field label="Name" error={errors.name?.message}>
              <Input
                {...register("name")}
                placeholder="Standard Primary Fees"
              />
            </Field>

            <Field
              label="Description"
              error={errors.description?.message}
              hint="Optional"
            >
              <textarea
                {...register("description")}
                rows={2}
                className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
                placeholder="When to use this template, who it's for…"
              />
            </Field>

            <Field label="Target class levels" hint="Optional tagging">
              <div className="flex flex-wrap gap-2">
                {LEVEL_OPTIONS.map((opt) => {
                  const active = (watchedLevels ?? []).includes(opt.value);
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => toggleLevel(opt.value)}
                      className={cn(
                        "rounded-full border px-3 py-1 text-xs font-medium transition",
                        active
                          ? "border-primary-600 bg-primary-100 text-primary-700"
                          : "border-border-soft bg-card text-muted-foreground hover:border-primary-300 hover:text-primary-700",
                      )}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </Field>

            <div className="border-t border-border-soft pt-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-foreground">
                  Fee lines
                </h3>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    append({
                      feeCategoryCode: "",
                      amount: 0,
                      dueDayOfMonth: 10,
                      finePerDay: 0,
                      fineAfterDays: 7,
                    })
                  }
                >
                  <Plus className="size-4" /> Add fee line
                </Button>
              </div>

              <div className="mt-3 grid gap-3">
                {fields.map((field, i) => (
                  <LineRow
                    key={field.id}
                    index={i}
                    register={register}
                    errors={errors}
                    canRemove={fields.length > 1}
                    onRemove={() => remove(i)}
                  />
                ))}
              </div>
              {errors.lines && !Array.isArray(errors.lines) && (
                <p className="mt-2 text-xs text-danger-fg">
                  {errors.lines.message}
                </p>
              )}
            </div>

            <DialogFooter className="-mx-5 -mb-5 border-t border-border-soft px-5 py-3">
              <Button
                variant="ghost"
                onClick={() => onOpenChange(false)}
                disabled={isSubmitting}
                type="button"
              >
                Cancel
              </Button>
              <Button variant="action" type="submit" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="size-4 animate-spin" />}
                {isEdit ? "Save changes" : "Create template"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

function LineRow({
  index,
  register,
  errors,
  canRemove,
  onRemove,
}: {
  index: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  register: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  errors: any;
  canRemove: boolean;
  onRemove: () => void;
}) {
  const [advanced, setAdvanced] = React.useState(false);
  const lineErrors = errors.lines?.[index] ?? {};
  return (
    <div className="rounded-lg border border-border-soft bg-background-subtle/40 p-3">
      <div className="grid gap-3 sm:grid-cols-[1.2fr_1fr_auto]">
        <Field label="Category code" error={lineErrors.feeCategoryCode?.message}>
          <Input
            {...register(`lines.${index}.feeCategoryCode` as const)}
            placeholder="TUITION"
            className="font-mono uppercase"
          />
        </Field>
        <Field label="Amount (Rs)" error={lineErrors.amount?.message}>
          <Input
            type="number"
            step="0.01"
            min="0"
            {...register(`lines.${index}.amount` as const, {
              valueAsNumber: true,
            })}
            placeholder="0"
          />
        </Field>
        <div className="flex items-end">
          {canRemove ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onRemove}
              aria-label="Remove line"
              className="hover:text-danger-fg"
            >
              <Trash2 className="size-4" />
            </Button>
          ) : (
            <div className="size-9" />
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={() => setAdvanced((v) => !v)}
        className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition hover:text-primary-700"
      >
        {advanced ? (
          <ChevronDown className="size-3" />
        ) : (
          <ChevronRight className="size-3" />
        )}
        Due date · fine settings
      </button>

      {advanced && (
        <div className="mt-2 grid gap-3 sm:grid-cols-3">
          <Field label="Due day" error={lineErrors.dueDayOfMonth?.message}>
            <Input
              type="number"
              min="1"
              max="31"
              {...register(`lines.${index}.dueDayOfMonth` as const, {
                valueAsNumber: true,
              })}
            />
          </Field>
          <Field label="Fine per day" error={lineErrors.finePerDay?.message}>
            <Input
              type="number"
              min="0"
              step="0.01"
              {...register(`lines.${index}.finePerDay` as const, {
                valueAsNumber: true,
              })}
            />
          </Field>
          <Field
            label="Fine after (days)"
            error={lineErrors.fineAfterDays?.message}
          >
            <Input
              type="number"
              min="0"
              max="365"
              {...register(`lines.${index}.fineAfterDays` as const, {
                valueAsNumber: true,
              })}
            />
          </Field>
        </div>
      )}
    </div>
  );
}
