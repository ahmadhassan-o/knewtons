// Edit a student's personal details. Class / section assignment is
// handled by a separate flow (assignToClass) and not part of this dialog
// — the spec calls out edit-vs-assign as different mental models.
//
// Permission gate happens at the caller (only shown when the user holds
// manage_students). Dialog calls tRPC student.update with whatever
// fields changed.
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
import { StudentPhotoInput } from "./student-photo-input";

const ID_RE = /^\d{5}-\d{7}-\d$/;

const formSchema = z.object({
  firstName: z.string().trim().min(1, "Required").max(80),
  lastName: z.string().trim().min(1, "Required").max(80),
  dateOfBirth: z.string().min(1, "Required"),
  gender: z.enum(["male", "female", "other"]),
  bForm: z
    .string()
    .trim()
    .optional()
    .refine(
      (v) => !v || ID_RE.test(v),
      "Use the format XXXXX-XXXXXXX-X",
    ),
  religion: z.string().trim().max(40).optional(),
  bloodGroup: z.string().trim().max(8).optional(),
  nationality: z.string().trim().max(50).optional(),
  address: z.string().trim().max(500).optional(),
  previousSchool: z.string().trim().max(200).optional(),
  medicalNotes: z.string().trim().max(2000).optional(),
  emergencyContact: z.string().trim().max(200).optional(),
});
type FormValues = z.input<typeof formSchema>;

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;

export type StudentEditValues = {
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  gender: "male" | "female" | "other";
  bForm: string | null;
  religion: string | null;
  bloodGroup: string | null;
  nationality: string;
  address: string | null;
  previousSchool: string | null;
  medicalNotes: string | null;
  emergencyContact: string | null;
  photoUrl?: string | null;
};

export function StudentEditDialog({
  open,
  onOpenChange,
  studentId,
  initial,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  studentId: string;
  initial: StudentEditValues;
  onSaved?: () => void | Promise<void>;
}) {
  const update = trpc.student.update.useMutation();

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: toFormDefaults(initial),
  });

  React.useEffect(() => {
    if (open) form.reset(toFormDefaults(initial));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function onSubmit(values: FormValues) {
    try {
      await update.mutateAsync({
        id: studentId,
        firstName: String(values.firstName),
        lastName: String(values.lastName),
        dateOfBirth: new Date(String(values.dateOfBirth)),
        gender: values.gender,
        bForm: values.bForm ? String(values.bForm) : null,
        religion: values.religion ? String(values.religion) : null,
        bloodGroup: values.bloodGroup ? String(values.bloodGroup) : null,
        nationality: values.nationality ? String(values.nationality) : "Pakistani",
        address: values.address ? String(values.address) : null,
        previousSchool: values.previousSchool ? String(values.previousSchool) : null,
        medicalNotes: values.medicalNotes ? String(values.medicalNotes) : null,
        emergencyContact: values.emergencyContact
          ? String(values.emergencyContact)
          : null,
      });
      toast.success("Student updated.");
      onOpenChange(false);
      await onSaved?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    }
  }

  const submitting = form.formState.isSubmitting || update.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Edit student</DialogTitle>
          <DialogDescription>
            Update personal details. Class assignment, branch transfer, and
            withdrawal each have their own dedicated flows.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="grid max-h-[70vh] gap-4 overflow-y-auto pr-1"
        >
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Photo
            </p>
            <StudentPhotoInput
              mode="upload"
              studentId={studentId}
              value={initial.photoUrl ?? null}
              firstName={initial.firstName}
              lastName={initial.lastName}
              onChanged={async () => {
                await onSaved?.();
              }}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="First name"
              error={form.formState.errors.firstName?.message}
            >
              <Input {...form.register("firstName")} />
            </Field>
            <Field
              label="Last name"
              error={form.formState.errors.lastName?.message}
            >
              <Input {...form.register("lastName")} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Date of birth"
              error={form.formState.errors.dateOfBirth?.message}
            >
              <Input type="date" {...form.register("dateOfBirth")} />
            </Field>
            <Field label="Gender" error={form.formState.errors.gender?.message}>
              <select
                {...form.register("gender")}
                className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
              >
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="B-Form"
              hint="Optional"
              error={form.formState.errors.bForm?.message}
            >
              <Input
                {...form.register("bForm")}
                placeholder="35202-1234567-8"
                inputMode="numeric"
              />
            </Field>
            <Field
              label="Nationality"
              error={form.formState.errors.nationality?.message}
            >
              <Input {...form.register("nationality")} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Religion" error={form.formState.errors.religion?.message}>
              <Input {...form.register("religion")} placeholder="Optional" />
            </Field>
            <Field
              label="Blood group"
              error={form.formState.errors.bloodGroup?.message}
            >
              <select
                {...form.register("bloodGroup")}
                className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
              >
                <option value="">—</option>
                {BLOOD_GROUPS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Address" error={form.formState.errors.address?.message}>
            <textarea
              {...form.register("address")}
              rows={2}
              className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
            />
          </Field>
          <Field
            label="Previous school"
            error={form.formState.errors.previousSchool?.message}
          >
            <Input {...form.register("previousSchool")} />
          </Field>
          <Field
            label="Medical notes"
            error={form.formState.errors.medicalNotes?.message}
          >
            <textarea
              {...form.register("medicalNotes")}
              rows={3}
              className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
              placeholder="Allergies, conditions, special accommodations…"
            />
          </Field>
          <Field
            label="Emergency contact"
            hint="Name + phone"
            error={form.formState.errors.emergencyContact?.message}
          >
            <Input
              {...form.register("emergencyContact")}
              placeholder="Aunt Sara — 0300-1234567"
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
            {submitting ? "Saving…" : "Save changes"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function toFormDefaults(initial: StudentEditValues): FormValues {
  return {
    firstName: initial.firstName,
    lastName: initial.lastName,
    dateOfBirth: initial.dateOfBirth,
    gender: initial.gender,
    bForm: initial.bForm ?? "",
    religion: initial.religion ?? "",
    bloodGroup: initial.bloodGroup ?? "",
    nationality: initial.nationality,
    address: initial.address ?? "",
    previousSchool: initial.previousSchool ?? "",
    medicalNotes: initial.medicalNotes ?? "",
    emergencyContact: initial.emergencyContact ?? "",
  };
}
