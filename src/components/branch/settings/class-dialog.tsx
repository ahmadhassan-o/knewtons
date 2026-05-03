// Class create / edit dialog. Two modes:
//   - create: name + level + shift + display order + initial sections
//     (≥1, names unique). Hits class.create which writes the class and
//     its sections in one transaction.
//   - edit: class metadata only — sections have their own dedicated
//     SectionDialog, called from the row of section pills on the parent
//     classes page.
"use client";
import * as React from "react";
import { useForm, useFieldArray, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Loader2, Plus, Trash2 } from "lucide-react";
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

export type ClassRow = {
  id: string;
  name: string;
  level: number;
  shift: "morning" | "evening" | "all_day";
  displayOrder: number;
};

const sectionRowSchema = z.object({
  name: z.string().trim().min(1, "Required").max(20),
  // Input may be a string (typed value), a number, or null (unset). The
  // transform normalises empty / null to a real null and parses a
  // numeric string into a number, then we pipe into the strict shape.
  capacity: z
    .union([z.string(), z.number(), z.null()])
    .transform((v) => (v === "" || v === null || v === undefined ? null : Number(v)))
    .pipe(z.number().int().positive().max(2000).nullable()),
});

const formSchema = z.object({
  name: z.string().trim().min(1, "Class name is required").max(50),
  level: z
    .union([z.string(), z.number()])
    .transform((v) => Number(v))
    .pipe(z.number().int().min(0).max(30)),
  shift: z.enum(["morning", "evening", "all_day"]),
  displayOrder: z
    .union([z.string(), z.number()])
    .transform((v) => (v === "" || v === null || v === undefined ? 0 : Number(v)))
    .pipe(z.number().int().min(0)),
  sections: z
    .array(sectionRowSchema)
    .min(1, "At least one section is required")
    .superRefine((arr, ctx) => {
      const seen = new Set<string>();
      arr.forEach((s, i) => {
        const key = s.name.trim().toLowerCase();
        if (seen.has(key)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Section names must be unique",
            path: [i, "name"],
          });
        }
        seen.add(key);
      });
    })
    .optional(),
});

type FormValues = z.input<typeof formSchema>;

export function ClassDialog({
  open,
  onOpenChange,
  branchId,
  cls,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  branchId: string;
  cls?: ClassRow;
  onSaved: () => void | Promise<void>;
}) {
  const isEdit = !!cls;
  const create = trpc.class.create.useMutation();
  const update = trpc.class.update.useMutation();

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: cls?.name ?? "",
      level: cls?.level ?? 1,
      shift: cls?.shift ?? "all_day",
      displayOrder: cls?.displayOrder ?? 0,
      sections: isEdit ? undefined : [{ name: "A", capacity: null }],
    },
  });

  const sectionsArray = useFieldArray({ control: form.control, name: "sections" });

  React.useEffect(() => {
    if (open) {
      form.reset({
        name: cls?.name ?? "",
        level: cls?.level ?? 1,
        shift: cls?.shift ?? "all_day",
        displayOrder: cls?.displayOrder ?? 0,
        sections: isEdit ? undefined : [{ name: "A", capacity: null }],
      });
    }
  }, [open, cls, isEdit, form]);

  async function onSubmit(values: FormValues) {
    try {
      if (isEdit && cls) {
        await update.mutateAsync({
          id: cls.id,
          name: String(values.name),
          level: Number(values.level),
          shift: values.shift,
          displayOrder: Number(values.displayOrder),
        });
        toast.success("Class updated.");
      } else {
        const sectionsPayload = (values.sections ?? []).map((s) => ({
          name: String(s.name),
          ...(s.capacity != null && s.capacity !== ""
            ? { capacity: Number(s.capacity) }
            : {}),
        }));
        await create.mutateAsync({
          branchId,
          name: String(values.name),
          level: Number(values.level),
          shift: values.shift,
          displayOrder: Number(values.displayOrder),
          sections: sectionsPayload,
        });
        toast.success("Class added.");
      }
      onOpenChange(false);
      await onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    }
  }

  const submitting = form.formState.isSubmitting;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? `Edit class — ${cls?.name}` : "Add class"}
          </DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Update the class details. Manage sections from the class card."
              : "Create a new class for this branch and seed it with at least one section."}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="grid max-h-[65vh] gap-4 overflow-y-auto"
        >
          <Field label="Class name" error={form.formState.errors.name?.message}>
            <Input
              {...form.register("name")}
              placeholder="Class 1"
              autoComplete="off"
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Level"
              hint="0 pre-school, 1 = Class 1, 11 = FSc Year 1, etc."
              error={form.formState.errors.level?.message as string | undefined}
            >
              <Input
                type="number"
                min={0}
                max={30}
                {...form.register("level")}
              />
            </Field>
            <Field label="Shift" error={form.formState.errors.shift?.message}>
              <Controller
                control={form.control}
                name="shift"
                render={({ field }) => (
                  <div className="grid grid-cols-3 gap-1.5">
                    {(["all_day", "morning", "evening"] as const).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => field.onChange(opt)}
                        className={
                          "rounded-lg border px-2 py-1.5 text-xs font-medium capitalize transition " +
                          (field.value === opt
                            ? "border-primary-600 bg-primary-50 text-primary-700"
                            : "border-border-soft bg-card text-muted-foreground hover:border-primary-200")
                        }
                      >
                        {opt === "all_day" ? "All day" : opt}
                      </button>
                    ))}
                  </div>
                )}
              />
            </Field>
          </div>

          <Field
            label="Display order"
            hint="Optional. Lower numbers sort first."
            error={
              form.formState.errors.displayOrder?.message as string | undefined
            }
          >
            <Input
              type="number"
              min={0}
              {...form.register("displayOrder")}
            />
          </Field>

          {!isEdit && (
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-medium text-foreground">
                  Initial sections
                </span>
                <span className="text-xs text-muted-foreground">
                  At least one
                </span>
              </div>
              <div className="grid gap-2">
                {sectionsArray.fields.map((field, i) => {
                  const errs = form.formState.errors.sections?.[i];
                  const nameErr = errs?.name?.message;
                  return (
                    <div
                      key={field.id}
                      className="grid grid-cols-[1fr_120px_auto] items-start gap-2"
                    >
                      <div className="grid gap-1">
                        <Input
                          {...form.register(`sections.${i}.name` as const)}
                          placeholder="A"
                          aria-invalid={!!nameErr}
                        />
                        {nameErr && (
                          <p className="text-[11px] text-danger-fg">{nameErr}</p>
                        )}
                      </div>
                      <Input
                        type="number"
                        min={1}
                        {...form.register(`sections.${i}.capacity` as const)}
                        placeholder="Capacity"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => sectionsArray.remove(i)}
                        disabled={sectionsArray.fields.length <= 1}
                        aria-label="Remove section"
                      >
                        <Trash2 className="size-4 text-danger-fg" />
                      </Button>
                    </div>
                  );
                })}
              </div>
              {form.formState.errors.sections?.message && (
                <p className="mt-2 text-xs text-danger-fg">
                  {form.formState.errors.sections.message as string}
                </p>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => sectionsArray.append({ name: "", capacity: null })}
                className="mt-2"
              >
                <Plus className="size-4" /> Add section
              </Button>
            </div>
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
            {submitting ? "Saving…" : isEdit ? "Save changes" : "Add class"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
