// Single-page, multi-section admission form. Submits to tRPC
// student.create which writes student + guardians + student_classes in
// one transaction; if it fails, nothing was committed.
//
// Sections (top→bottom):
//   A. Student details
//   B. Address
//   C. Class assignment
//   D. Guardians (repeatable)
//   E. Additional info — pickup chips, medical, emergency contact
//
// Validation: at least one guardian, exactly one primary contact (we
// auto-elect the first if the user didn't tick any). Class + Section
// must move together — pick both or neither.
"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm, useFieldArray, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import {
  Loader2,
  Plus,
  Trash2,
  Users,
  KeyRound,
  X,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/onboarding/field";
import { SettingsSection } from "@/components/owner/settings/section";
import { StudentPhotoInput } from "./student-photo-input";

const ID_RE = /^\d{5}-\d{7}-\d$/;

const RELATIONSHIPS = [
  { value: "father", label: "Father" },
  { value: "mother", label: "Mother" },
  { value: "brother", label: "Brother" },
  { value: "sister", label: "Sister" },
  { value: "uncle", label: "Uncle" },
  { value: "aunt", label: "Aunt" },
  { value: "grandfather", label: "Grandfather" },
  { value: "grandmother", label: "Grandmother" },
  { value: "guardian", label: "Guardian" },
  { value: "other", label: "Other" },
] as const;

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;

const guardianSchema = z.object({
  firstName: z.string().trim().min(1, "Required").max(80),
  lastName: z.string().trim().min(1, "Required").max(80),
  relationship: z.enum(
    RELATIONSHIPS.map((r) => r.value) as [string, ...string[]],
  ),
  cnic: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || ID_RE.test(v), "Use the format XXXXX-XXXXXXX-X"),
  phone: z.string().trim().min(5, "Required").max(40),
  email: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || /.+@.+\..+/.test(v), "Invalid email"),
  occupation: z.string().trim().max(120).optional(),
  address: z.string().trim().max(500).optional(),
  isPrimaryContact: z.boolean().optional(),
});

const formSchema = z
  .object({
    firstName: z.string().trim().min(1, "Required").max(80),
    lastName: z.string().trim().min(1, "Required").max(80),
    dateOfBirth: z.string().min(1, "Required"),
    gender: z.enum(["male", "female", "other"]),
    bForm: z
      .string()
      .trim()
      .optional()
      .refine((v) => !v || ID_RE.test(v), "Use the format XXXXX-XXXXXXX-X"),
    religion: z.string().trim().max(40).optional(),
    nationality: z.string().trim().max(50).optional(),
    bloodGroup: z.string().trim().max(8).optional(),
    address: z.string().trim().max(500).optional(),
    classId: z.string().optional(),
    sectionId: z.string().optional(),
    rollNumber: z
      .union([z.string(), z.number(), z.literal("")])
      .optional()
      .transform((v) =>
        v === "" || v === undefined || v === null ? "" : String(v),
      ),
    admissionDate: z.string().optional(),
    previousSchool: z.string().trim().max(200).optional(),
    medicalNotes: z.string().trim().max(2000).optional(),
    emergencyContact: z.string().trim().max(200).optional(),
    pickupAuthorized: z.array(z.string().trim().min(1).max(200)).optional(),
    guardians: z.array(guardianSchema).min(1, "At least one guardian"),
  })
  .superRefine((val, ctx) => {
    if (Boolean(val.classId) !== Boolean(val.sectionId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Pick both a class and a section, or leave both blank.",
        path: ["sectionId"],
      });
    }
  });

type FormValues = z.input<typeof formSchema>;

export function StudentAdmissionForm({ branchId }: { branchId: string }) {
  const router = useRouter();
  const classesQuery = trpc.class.listForBranch.useQuery({ branchId });
  const create = trpc.student.create.useMutation();
  const updatePhoto = trpc.student.updatePhoto.useMutation();

  // Photo is held client-side until the student row exists; we then POST
  // the file to /api/upload/student-photo (which needs a real studentId)
  // and stamp the URL via student.updatePhoto. This keeps the flow
  // atomic from the user's POV — one button to submit everything.
  const [photoFile, setPhotoFile] = React.useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = React.useState<string | null>(null);

  const today = new Date().toISOString().slice(0, 10);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      dateOfBirth: "",
      gender: "male",
      bForm: "",
      religion: "",
      nationality: "Pakistani",
      bloodGroup: "",
      address: "",
      classId: "",
      sectionId: "",
      rollNumber: "",
      admissionDate: today,
      previousSchool: "",
      medicalNotes: "",
      emergencyContact: "",
      pickupAuthorized: [],
      guardians: [
        {
          firstName: "",
          lastName: "",
          relationship: "father",
          phone: "",
          cnic: "",
          email: "",
          occupation: "",
          address: "",
          isPrimaryContact: true,
        },
      ],
    },
  });

  const guardians = useFieldArray({ control: form.control, name: "guardians" });

  const watchedClassId = form.watch("classId");
  const watchedSectionId = form.watch("sectionId");
  const allClasses = classesQuery.data ?? [];
  const selectedClass = allClasses.find((c) => c.id === watchedClassId);
  const sections = selectedClass?.sections ?? [];

  // Fetch a suggested roll number from the server when the section
  // changes. We use the cached query infra so a fresh refetch lands
  // each time the user picks a new section.
  // The next-roll suggestion is implemented client-side via the
  // student.list endpoint; cleaner would be a dedicated procedure.
  // For now we just leave the field empty and let the server pick.
  React.useEffect(() => {
    if (!watchedSectionId) form.setValue("rollNumber", "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchedSectionId]);

  // Pickup-chip state: typed text becomes a chip on Enter.
  const [pickupInput, setPickupInput] = React.useState("");
  function addPickup() {
    const v = pickupInput.trim();
    if (!v) return;
    const current = (form.getValues("pickupAuthorized") ?? []) as string[];
    if (current.includes(v)) {
      setPickupInput("");
      return;
    }
    form.setValue("pickupAuthorized", [...current, v]);
    setPickupInput("");
  }
  function removePickup(i: number) {
    const current = (form.getValues("pickupAuthorized") ?? []) as string[];
    form.setValue(
      "pickupAuthorized",
      current.filter((_, idx) => idx !== i),
    );
  }

  async function onSubmit(values: FormValues) {
    // Auto-elect the first guardian as primary if none ticked.
    const guardiansList = (values.guardians ?? []).map((g) => ({ ...g }));
    if (!guardiansList.some((g) => g.isPrimaryContact)) {
      if (guardiansList[0]) guardiansList[0].isPrimaryContact = true;
    }

    try {
      const created = await create.mutateAsync({
        branchId,
        firstName: String(values.firstName),
        lastName: String(values.lastName),
        dateOfBirth: new Date(String(values.dateOfBirth)),
        gender: values.gender,
        bForm: values.bForm ? String(values.bForm) : undefined,
        religion: values.religion ? String(values.religion) : undefined,
        nationality: values.nationality ? String(values.nationality) : undefined,
        bloodGroup: values.bloodGroup ? String(values.bloodGroup) : undefined,
        address: values.address ? String(values.address) : undefined,
        classId: values.classId ? String(values.classId) : undefined,
        sectionId: values.sectionId ? String(values.sectionId) : undefined,
        admissionDate: values.admissionDate
          ? new Date(String(values.admissionDate))
          : undefined,
        previousSchool: values.previousSchool
          ? String(values.previousSchool)
          : undefined,
        medicalNotes: values.medicalNotes ? String(values.medicalNotes) : undefined,
        emergencyContact: values.emergencyContact
          ? String(values.emergencyContact)
          : undefined,
        pickupAuthorized:
          (values.pickupAuthorized ?? []).length > 0
            ? (values.pickupAuthorized as string[])
            : undefined,
        guardians: guardiansList.map((g) => ({
          firstName: String(g.firstName),
          lastName: String(g.lastName),
          relationship: g.relationship as
            | "father"
            | "mother"
            | "brother"
            | "sister"
            | "uncle"
            | "aunt"
            | "grandfather"
            | "grandmother"
            | "guardian"
            | "other",
          phone: String(g.phone),
          cnic: g.cnic ? String(g.cnic) : undefined,
          email: g.email ? String(g.email) : undefined,
          isPrimaryContact: !!g.isPrimaryContact,
        })),
      });
      // Upload the photo (if any) now that we have a real studentId.
      // A photo failure shouldn't roll back the admission — surface it
      // as a non-fatal toast and let the operator retry from the
      // profile page.
      if (photoFile) {
        try {
          const fd = new FormData();
          fd.append("file", photoFile);
          fd.append("studentId", created.id);
          const res = await fetch("/api/upload/student-photo", {
            method: "POST",
            body: fd,
          });
          if (!res.ok) {
            const body = (await res.json().catch(() => null)) as
              | { error?: string }
              | null;
            throw new Error(body?.error ?? `Photo upload failed (${res.status})`);
          }
          const { url } = (await res.json()) as { url: string };
          await updatePhoto.mutateAsync({
            studentId: created.id,
            photoUrl: url,
          });
        } catch (photoErr) {
          toast.error(
            photoErr instanceof Error
              ? `Student admitted, but photo failed: ${photoErr.message}`
              : "Student admitted, but photo upload failed.",
          );
        }
      }

      toast.success("Student admitted.");
      router.push(`/b/${branchId}/students/${created.id}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not admit student");
    }
  }

  const submitting = form.formState.isSubmitting || create.isPending;
  const pickupAuthorized = (form.watch("pickupAuthorized") ?? []) as string[];

  return (
    <form
      onSubmit={form.handleSubmit(onSubmit)}
      className="grid gap-6"
      noValidate
    >
      {/* Section A — Student details */}
      <SettingsSection
        title="Student details"
        description="Basic identifiers. The GR number is generated automatically on save."
      >
        <div className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="First name"
              error={form.formState.errors.firstName?.message}
            >
              <Input
                {...form.register("firstName")}
                placeholder="Ali"
                autoComplete="off"
              />
            </Field>
            <Field
              label="Last name"
              error={form.formState.errors.lastName?.message}
            >
              <Input
                {...form.register("lastName")}
                placeholder="Khan"
                autoComplete="off"
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field
              label="Date of birth"
              error={form.formState.errors.dateOfBirth?.message}
            >
              <Input type="date" {...form.register("dateOfBirth")} />
            </Field>
            <Field label="Gender" error={form.formState.errors.gender?.message}>
              <Controller
                control={form.control}
                name="gender"
                render={({ field }) => (
                  <div className="grid grid-cols-3 gap-1.5">
                    {(["male", "female", "other"] as const).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => field.onChange(g)}
                        className={cn(
                          "rounded-lg border px-2 py-1.5 text-xs font-medium capitalize transition",
                          field.value === g
                            ? "border-primary-600 bg-primary-50 text-primary-700"
                            : "border-border-soft bg-card text-muted-foreground hover:border-primary-200",
                        )}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                )}
              />
            </Field>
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
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field
              label="Religion"
              hint="Optional"
              error={form.formState.errors.religion?.message}
            >
              <Input {...form.register("religion")} />
            </Field>
            <Field
              label="Nationality"
              error={form.formState.errors.nationality?.message}
            >
              <Input {...form.register("nationality")} />
            </Field>
            <Field
              label="Blood group"
              hint="Optional"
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

          <div className="grid gap-2">
            <span className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Photo
            </span>
            <StudentPhotoInput
              mode="select"
              value={photoPreview}
              firstName={form.watch("firstName") as string}
              lastName={form.watch("lastName") as string}
              onSelect={(file, preview) => {
                setPhotoFile(file);
                setPhotoPreview(preview);
              }}
            />
          </div>
        </div>
      </SettingsSection>

      {/* Section B — Address */}
      <SettingsSection title="Address" description="Where the student lives. Optional.">
        <Field label="Address" error={form.formState.errors.address?.message}>
          <textarea
            {...form.register("address")}
            rows={2}
            placeholder="House #, street, area, city"
            className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
          />
        </Field>
      </SettingsSection>

      {/* Section C — Class assignment */}
      <SettingsSection
        title="Class assignment"
        description="Optional now — you can assign a class later from the student profile."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Class" error={form.formState.errors.classId?.message}>
            <select
              {...form.register("classId")}
              className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
              onChange={(e) => {
                form.setValue("classId", e.target.value);
                form.setValue("sectionId", "");
              }}
            >
              <option value="">—</option>
              {allClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Section" error={form.formState.errors.sectionId?.message}>
            <select
              {...form.register("sectionId")}
              disabled={!watchedClassId}
              className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:bg-background-subtle disabled:opacity-50"
            >
              <option value="">{watchedClassId ? "—" : "Pick a class first"}</option>
              {sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label="Roll number"
            hint="Auto-assigned if blank"
            error={form.formState.errors.rollNumber?.message as string | undefined}
          >
            <Input
              {...form.register("rollNumber")}
              type="number"
              min={1}
              max={10000}
              disabled={!watchedSectionId}
            />
          </Field>
          <Field
            label="Admission date"
            error={form.formState.errors.admissionDate?.message}
          >
            <Input type="date" {...form.register("admissionDate")} />
          </Field>
        </div>
      </SettingsSection>

      {/* Section D — Guardians */}
      <SettingsSection
        title="Guardians"
        description="At least one guardian is required. Mark exactly one as the primary contact."
        action={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() =>
              guardians.append({
                firstName: "",
                lastName: "",
                relationship: "father",
                phone: "",
                cnic: "",
                email: "",
                occupation: "",
                address: "",
                isPrimaryContact: false,
              })
            }
          >
            <Plus className="size-4" /> Add guardian
          </Button>
        }
      >
        <div className="grid gap-4">
          {guardians.fields.map((field, i) => {
            const errs = form.formState.errors.guardians?.[i];
            return (
              <div
                key={field.id}
                className="rounded-xl border border-border-soft bg-background-subtle/40 p-4"
              >
                <header className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="grid size-7 place-items-center rounded-full bg-primary-100 text-primary-700">
                      <Users className="size-3.5" />
                    </div>
                    <span className="text-sm font-medium text-foreground">
                      Guardian #{i + 1}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <input
                        type="checkbox"
                        {...form.register(
                          `guardians.${i}.isPrimaryContact` as const,
                        )}
                        className="size-3.5 rounded border-input accent-primary-600"
                        onChange={(e) => {
                          // Only one primary at a time. Untick others when
                          // this one ticks.
                          if (e.target.checked) {
                            const list = form.getValues("guardians");
                            list.forEach((_, idx) => {
                              form.setValue(
                                `guardians.${idx}.isPrimaryContact` as const,
                                idx === i,
                              );
                            });
                          } else {
                            form.setValue(
                              `guardians.${i}.isPrimaryContact` as const,
                              false,
                            );
                          }
                        }}
                      />
                      Primary contact
                    </label>
                    {guardians.fields.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Remove guardian"
                        onClick={() => guardians.remove(i)}
                      >
                        <Trash2 className="size-4 text-danger-fg" />
                      </Button>
                    )}
                  </div>
                </header>

                <div className="grid gap-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field
                      label="First name"
                      error={errs?.firstName?.message}
                    >
                      <Input
                        {...form.register(
                          `guardians.${i}.firstName` as const,
                        )}
                      />
                    </Field>
                    <Field
                      label="Last name"
                      error={errs?.lastName?.message}
                    >
                      <Input
                        {...form.register(
                          `guardians.${i}.lastName` as const,
                        )}
                      />
                    </Field>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <Field
                      label="Relationship"
                      error={errs?.relationship?.message as string | undefined}
                    >
                      <select
                        {...form.register(
                          `guardians.${i}.relationship` as const,
                        )}
                        className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
                      >
                        {RELATIONSHIPS.map((r) => (
                          <option key={r.value} value={r.value}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field
                      label="Phone"
                      error={errs?.phone?.message}
                    >
                      <Input
                        {...form.register(`guardians.${i}.phone` as const)}
                        placeholder="0300-1234567"
                        inputMode="tel"
                      />
                    </Field>
                    <Field
                      label="CNIC"
                      hint="Optional"
                      error={errs?.cnic?.message}
                    >
                      <div className="relative">
                        <KeyRound className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-tertiary-foreground" />
                        <Input
                          {...form.register(`guardians.${i}.cnic` as const)}
                          placeholder="35202-1234567-8"
                          inputMode="numeric"
                          className="pl-8"
                        />
                      </div>
                    </Field>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Email" hint="Optional" error={errs?.email?.message}>
                      <Input
                        type="email"
                        {...form.register(`guardians.${i}.email` as const)}
                      />
                    </Field>
                    <Field
                      label="Occupation"
                      hint="Optional"
                      error={errs?.occupation?.message}
                    >
                      <Input
                        {...form.register(`guardians.${i}.occupation` as const)}
                      />
                    </Field>
                  </div>
                  <Field
                    label="Address"
                    hint="Optional"
                    error={errs?.address?.message}
                  >
                    <textarea
                      {...form.register(`guardians.${i}.address` as const)}
                      rows={2}
                      className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
                    />
                  </Field>
                </div>
              </div>
            );
          })}
          {form.formState.errors.guardians?.message && (
            <p className="text-xs text-danger-fg">
              {form.formState.errors.guardians.message as string}
            </p>
          )}
        </div>
      </SettingsSection>

      {/* Section E — Additional info */}
      <SettingsSection
        title="Additional info"
        description="Optional. Helps reception, attendance, and emergencies."
      >
        <div className="grid gap-4">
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
              placeholder="Allergies, ongoing conditions, accommodations…"
              className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
            />
          </Field>
          <Field
            label="Emergency contact"
            hint="Name and phone"
            error={form.formState.errors.emergencyContact?.message}
          >
            <Input
              {...form.register("emergencyContact")}
              placeholder="Aunt Sara — 0300-1234567"
            />
          </Field>
          <Field
            label="Authorized for pickup"
            hint="Type a name and press Enter to add a chip."
          >
            <div className="grid gap-2">
              <Input
                value={pickupInput}
                onChange={(e) => setPickupInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addPickup();
                  }
                }}
                placeholder="e.g. Uncle Bilal"
              />
              {pickupAuthorized.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {pickupAuthorized.map((p, idx) => (
                    <span
                      key={`${p}-${idx}`}
                      className="inline-flex items-center gap-1 rounded-full bg-primary-100 px-2 py-0.5 text-xs font-medium text-primary-700"
                    >
                      {p}
                      <button
                        type="button"
                        onClick={() => removePickup(idx)}
                        aria-label={`Remove ${p}`}
                        className="rounded-full hover:bg-primary-200/50"
                      >
                        <X className="size-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </Field>
        </div>
      </SettingsSection>

      {/* Footer */}
      <div className="sticky bottom-0 -mx-4 flex items-center justify-end gap-2 border-t border-border-soft bg-background-admin/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <Button
          type="button"
          variant="ghost"
          onClick={() => router.push(`/b/${branchId}/students`)}
          disabled={submitting}
        >
          Cancel
        </Button>
        <Button type="submit" variant="action" disabled={submitting}>
          {submitting && <Loader2 className="size-4 animate-spin" />}
          {submitting ? "Admitting…" : "Add student"}
        </Button>
      </div>
    </form>
  );
}
