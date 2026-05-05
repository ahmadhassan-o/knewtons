// Create / edit inquiry dialog. Captures student basics, parent contact,
// source, notes, follow-up date. Submits to tRPC admission.createInquiry
// or admission.updateInquiry.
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

const ID_RE = /^\d{5}-\d{7}-\d$/;

const SOURCE_OPTIONS = [
  { value: "walk_in", label: "Walk-in" },
  { value: "phone", label: "Phone" },
  { value: "referral", label: "Referral" },
  { value: "website", label: "Website" },
  { value: "social_media", label: "Social media" },
  { value: "other", label: "Other" },
] as const;

const formSchema = z.object({
  studentFirstName: z.string().trim().min(1, "Required").max(80),
  studentLastName: z.string().trim().min(1, "Required").max(80),
  studentDateOfBirth: z.string().optional(),
  intendedClassId: z.string().optional(),
  parentName: z.string().trim().min(1, "Required").max(160),
  parentPhone: z.string().trim().min(5, "Required").max(40),
  parentEmail: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || /.+@.+\..+/.test(v), "Invalid email"),
  parentCnic: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || ID_RE.test(v), "Use the format XXXXX-XXXXXXX-X"),
  address: z.string().trim().max(500).optional(),
  previousSchool: z.string().trim().max(200).optional(),
  inquirySource: z.enum([
    "walk_in",
    "phone",
    "referral",
    "website",
    "social_media",
    "other",
  ]),
  referredBy: z.string().trim().max(160).optional(),
  notes: z.string().trim().max(2000).optional(),
  nextFollowupDate: z.string().optional(),
});

type FormValues = z.input<typeof formSchema>;

export type InquiryDialogInitial = Partial<FormValues> & { id?: string };

export function InquiryDialog({
  open,
  onOpenChange,
  branchId,
  initial,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  branchId: string;
  initial?: InquiryDialogInitial;
  onSaved?: () => void | Promise<void>;
}) {
  const isEdit = !!initial?.id;
  const utils = trpc.useUtils();
  const create = trpc.admission.createInquiry.useMutation();
  const update = trpc.admission.updateInquiry.useMutation();
  const classesQuery = trpc.class.listForBranch.useQuery({ branchId });

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: defaultsFrom(initial),
  });

  React.useEffect(() => {
    if (open) form.reset(defaultsFrom(initial));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial?.id]);

  const watchedSource = form.watch("inquirySource");

  async function onSubmit(values: FormValues) {
    try {
      if (isEdit && initial?.id) {
        await update.mutateAsync({
          id: initial.id,
          studentFirstName: String(values.studentFirstName),
          studentLastName: String(values.studentLastName),
          studentDateOfBirth: values.studentDateOfBirth
            ? new Date(String(values.studentDateOfBirth))
            : null,
          intendedClassId: values.intendedClassId
            ? String(values.intendedClassId)
            : null,
          parentName: String(values.parentName),
          parentPhone: String(values.parentPhone),
          parentEmail: values.parentEmail ? String(values.parentEmail) : null,
          parentCnic: values.parentCnic ? String(values.parentCnic) : null,
          address: values.address ? String(values.address) : null,
          previousSchool: values.previousSchool
            ? String(values.previousSchool)
            : null,
          inquirySource: values.inquirySource,
          referredBy: values.referredBy ? String(values.referredBy) : null,
          notes: values.notes ? String(values.notes) : null,
          nextFollowupDate: values.nextFollowupDate
            ? new Date(String(values.nextFollowupDate))
            : null,
        });
        toast.success("Inquiry updated.");
      } else {
        await create.mutateAsync({
          branchId,
          studentFirstName: String(values.studentFirstName),
          studentLastName: String(values.studentLastName),
          studentDateOfBirth: values.studentDateOfBirth
            ? new Date(String(values.studentDateOfBirth))
            : undefined,
          intendedClassId: values.intendedClassId
            ? String(values.intendedClassId)
            : undefined,
          parentName: String(values.parentName),
          parentPhone: String(values.parentPhone),
          parentEmail: values.parentEmail
            ? String(values.parentEmail)
            : undefined,
          parentCnic: values.parentCnic
            ? String(values.parentCnic)
            : undefined,
          address: values.address ? String(values.address) : undefined,
          previousSchool: values.previousSchool
            ? String(values.previousSchool)
            : undefined,
          inquirySource: values.inquirySource,
          referredBy: values.referredBy
            ? String(values.referredBy)
            : undefined,
          notes: values.notes ? String(values.notes) : undefined,
          nextFollowupDate: values.nextFollowupDate
            ? new Date(String(values.nextFollowupDate))
            : undefined,
        });
        toast.success("Inquiry logged.");
      }
      onOpenChange(false);
      await utils.admission.listInquiries.invalidate({ branchId });
      await onSaved?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    }
  }

  const submitting =
    form.formState.isSubmitting || create.isPending || update.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? "Edit inquiry" : "Log new inquiry"}
          </DialogTitle>
          <DialogDescription>
            Capture details now; you can advance the inquiry through the
            funnel from the kanban or table view.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="grid max-h-[70vh] gap-4 overflow-y-auto pr-1"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Student first name"
              error={form.formState.errors.studentFirstName?.message}
            >
              <Input {...form.register("studentFirstName")} />
            </Field>
            <Field
              label="Student last name"
              error={form.formState.errors.studentLastName?.message}
            >
              <Input {...form.register("studentLastName")} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Student DOB"
              hint="Optional"
              error={form.formState.errors.studentDateOfBirth?.message}
            >
              <Input type="date" {...form.register("studentDateOfBirth")} />
            </Field>
            <Field
              label="Intended class"
              hint="Optional"
              error={form.formState.errors.intendedClassId?.message}
            >
              <select
                {...form.register("intendedClassId")}
                className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
              >
                <option value="">—</option>
                {(classesQuery.data ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Parent name"
              error={form.formState.errors.parentName?.message}
            >
              <Input {...form.register("parentName")} />
            </Field>
            <Field
              label="Parent phone"
              error={form.formState.errors.parentPhone?.message}
            >
              <Input
                {...form.register("parentPhone")}
                inputMode="tel"
                placeholder="0300-1234567"
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Parent email"
              hint="Optional"
              error={form.formState.errors.parentEmail?.message}
            >
              <Input type="email" {...form.register("parentEmail")} />
            </Field>
            <Field
              label="Parent CNIC"
              hint="Optional"
              error={form.formState.errors.parentCnic?.message}
            >
              <Input
                {...form.register("parentCnic")}
                placeholder="35202-1234567-8"
              />
            </Field>
          </div>
          <Field
            label="Address"
            hint="Optional"
            error={form.formState.errors.address?.message}
          >
            <textarea
              {...form.register("address")}
              rows={2}
              className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
            />
          </Field>
          <Field
            label="Previous school"
            hint="Optional"
            error={form.formState.errors.previousSchool?.message}
          >
            <Input {...form.register("previousSchool")} />
          </Field>

          <Field
            label="Source"
            error={form.formState.errors.inquirySource?.message}
          >
            <div className="flex flex-wrap gap-1.5">
              {SOURCE_OPTIONS.map((o) => (
                <label
                  key={o.value}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border-soft bg-card px-3 py-1 text-xs font-medium text-foreground hover:bg-primary-50"
                >
                  <input
                    type="radio"
                    value={o.value}
                    {...form.register("inquirySource")}
                    className="size-3 accent-primary-600"
                  />
                  {o.label}
                </label>
              ))}
            </div>
          </Field>

          {watchedSource === "referral" && (
            <Field
              label="Referred by"
              error={form.formState.errors.referredBy?.message}
            >
              <Input
                {...form.register("referredBy")}
                placeholder="Name of person who referred them"
              />
            </Field>
          )}

          <Field
            label="Notes"
            hint="Optional"
            error={form.formState.errors.notes?.message}
          >
            <textarea
              {...form.register("notes")}
              rows={3}
              className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
              placeholder="Notes from the conversation, follow-up reminders…"
            />
          </Field>

          <Field
            label="Next follow-up"
            hint="Optional"
            error={form.formState.errors.nextFollowupDate?.message}
          >
            <Input type="date" {...form.register("nextFollowupDate")} />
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
            {submitting
              ? "Saving…"
              : isEdit
                ? "Save changes"
                : "Log inquiry"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function defaultsFrom(initial?: InquiryDialogInitial): FormValues {
  return {
    studentFirstName: initial?.studentFirstName ?? "",
    studentLastName: initial?.studentLastName ?? "",
    studentDateOfBirth: initial?.studentDateOfBirth ?? "",
    intendedClassId: initial?.intendedClassId ?? "",
    parentName: initial?.parentName ?? "",
    parentPhone: initial?.parentPhone ?? "",
    parentEmail: initial?.parentEmail ?? "",
    parentCnic: initial?.parentCnic ?? "",
    address: initial?.address ?? "",
    previousSchool: initial?.previousSchool ?? "",
    inquirySource: (initial?.inquirySource as FormValues["inquirySource"]) ?? "walk_in",
    referredBy: initial?.referredBy ?? "",
    notes: initial?.notes ?? "",
    nextFollowupDate: initial?.nextFollowupDate ?? "",
  };
}
