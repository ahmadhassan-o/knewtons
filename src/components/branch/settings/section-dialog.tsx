// Section create / edit dialog. Edit mode also exposes a "Deactivate"
// button in the footer — soft-delete is the right primary action for a
// section since rosters and attendance later FK into the row.
//
// The class-teacher dropdown shows the institution's teachers,
// class_teachers, and academic coordinators. We deliberately don't scope
// to "members of this branch" because a teacher may hold an
// institution-wide membership (branchId = null) and still teach here.
"use client";
import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Loader2, EyeOff } from "lucide-react";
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

export type SectionRow = {
  id: string;
  name: string;
  capacity: number | null;
  classTeacherId: string | null;
};

const TEACHING_ROLES = new Set([
  "teacher",
  "class_teacher",
  "academic_coordinator",
]);

const formSchema = z.object({
  name: z.string().trim().min(1, "Required").max(20),
  // Allow null in the input so the "not set" default doesn't fail
  // type-checking; the transform normalises empty strings + null to null
  // and converts a numeric string to a number.
  capacity: z
    .union([z.string(), z.number(), z.null()])
    .transform((v) => (v === "" || v === null || v === undefined ? null : Number(v)))
    .pipe(z.number().int().positive().max(2000).nullable()),
  classTeacherId: z.string().nullable(),
});

type FormValues = z.input<typeof formSchema>;

export function SectionDialog({
  open,
  onOpenChange,
  classId,
  className,
  section,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  classId: string;
  className: string;
  section?: SectionRow;
  onSaved: () => void | Promise<void>;
}) {
  const isEdit = !!section;
  const create = trpc.section.create.useMutation();
  const update = trpc.section.update.useMutation();
  const deactivate = trpc.section.deactivate.useMutation();

  const teamQuery = trpc.team.list.useQuery({ includePending: false });
  const teachers = (teamQuery.data?.active ?? [])
    .filter((row) => TEACHING_ROLES.has(row.membership.role))
    .map((row) => ({
      id: row.user.id,
      name: row.user.name,
      email: row.user.email,
      role: row.membership.role,
    }));

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: section?.name ?? "",
      capacity: section?.capacity ?? null,
      classTeacherId: section?.classTeacherId ?? null,
    },
  });

  React.useEffect(() => {
    if (open) {
      form.reset({
        name: section?.name ?? "",
        capacity: section?.capacity ?? null,
        classTeacherId: section?.classTeacherId ?? null,
      });
    }
  }, [open, section, form]);

  async function onSubmit(values: FormValues) {
    try {
      const capacity =
        values.capacity == null || values.capacity === ""
          ? null
          : Number(values.capacity);
      if (isEdit && section) {
        await update.mutateAsync({
          id: section.id,
          name: String(values.name),
          capacity,
          classTeacherId: values.classTeacherId ?? null,
        });
        toast.success("Section updated.");
      } else {
        await create.mutateAsync({
          classId,
          name: String(values.name),
          ...(capacity != null ? { capacity } : {}),
          classTeacherId: values.classTeacherId ?? null,
        });
        toast.success("Section added.");
      }
      onOpenChange(false);
      await onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    }
  }

  async function onDeactivate() {
    if (!section) return;
    try {
      await deactivate.mutateAsync({ id: section.id });
      toast.success("Section deactivated.");
      onOpenChange(false);
      await onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Deactivate failed");
    }
  }

  const submitting = form.formState.isSubmitting;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? `Edit section — ${section?.name}` : "Add section"}
          </DialogTitle>
          <DialogDescription>
            {isEdit
              ? `Update section details for ${className}.`
              : `Add a new section to ${className}.`}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-4">
          <Field label="Section name" error={form.formState.errors.name?.message}>
            <Input
              {...form.register("name")}
              placeholder="A"
              autoComplete="off"
            />
          </Field>

          <Field
            label="Capacity"
            hint="Optional — leave blank for no limit."
            error={form.formState.errors.capacity?.message as string | undefined}
          >
            <Input
              type="number"
              min={1}
              {...form.register("capacity")}
              placeholder="30"
            />
          </Field>

          <Field label="Class teacher" hint="Optional">
            {teamQuery.isLoading ? (
              <p className="text-xs text-muted-foreground">Loading teachers…</p>
            ) : teachers.length === 0 ? (
              <p className="rounded-md border border-dashed border-border-soft bg-background-subtle px-3 py-2 text-xs text-muted-foreground">
                No teachers added yet. Invite teaching staff from /settings/team.
              </p>
            ) : (
              <select
                value={form.watch("classTeacherId") ?? ""}
                onChange={(e) =>
                  form.setValue("classTeacherId", e.target.value || null, {
                    shouldDirty: true,
                  })
                }
                className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
              >
                <option value="">— Not assigned —</option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} · {t.role.replace(/_/g, " ")}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </form>

        <DialogFooter className="-mx-4 -mb-4 flex-col items-stretch gap-2 px-4 py-3 sm:flex-row sm:justify-between">
          <div>
            {isEdit && (
              <Button
                variant="ghost"
                onClick={onDeactivate}
                disabled={submitting || deactivate.isPending}
                className="hover:text-danger-fg"
              >
                <EyeOff className="size-4" /> Deactivate
              </Button>
            )}
          </div>
          <div className="flex justify-end gap-2">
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
              {submitting ? "Saving…" : isEdit ? "Save changes" : "Add section"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
