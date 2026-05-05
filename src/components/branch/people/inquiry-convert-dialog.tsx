// Convert an inquiry into a fully-admitted student. Pre-fills from the
// inquiry, prompts for the missing required fields (gender, class, section,
// roll, admission date), and calls tRPC admission.convertToStudent.
"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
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

const formSchema = z.object({
  studentFirstName: z.string().trim().min(1, "Required").max(80),
  studentLastName: z.string().trim().min(1, "Required").max(80),
  dateOfBirth: z.string().min(1, "Required"),
  gender: z.enum(["male", "female", "other"]),
  bForm: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || ID_RE.test(v), "Use the format XXXXX-XXXXXXX-X"),
  classId: z.string().min(1, "Pick a class"),
  sectionId: z.string().min(1, "Pick a section"),
  rollNumber: z
    .union([z.string(), z.number(), z.literal("")])
    .optional()
    .transform((v) => (v === "" || v == null ? "" : String(v))),
  admissionDate: z.string().min(1, "Required"),
});

type FormValues = z.input<typeof formSchema>;

export type InquiryConvertInitial = {
  inquiryId: string;
  branchId: string;
  studentFirstName: string;
  studentLastName: string;
  studentDateOfBirth: string | null;
  intendedClassId: string | null;
};

export function InquiryConvertDialog({
  open,
  onOpenChange,
  initial,
  onConverted,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  initial: InquiryConvertInitial;
  onConverted?: () => void | Promise<void>;
}) {
  const router = useRouter();
  const utils = trpc.useUtils();
  const convert = trpc.admission.convertToStudent.useMutation();
  const classesQuery = trpc.class.listForBranch.useQuery({
    branchId: initial.branchId,
  });

  const today = new Date().toISOString().slice(0, 10);
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      studentFirstName: initial.studentFirstName,
      studentLastName: initial.studentLastName,
      dateOfBirth: initial.studentDateOfBirth ?? "",
      gender: "male",
      bForm: "",
      classId: initial.intendedClassId ?? "",
      sectionId: "",
      rollNumber: "",
      admissionDate: today,
    },
  });

  React.useEffect(() => {
    if (open) {
      form.reset({
        studentFirstName: initial.studentFirstName,
        studentLastName: initial.studentLastName,
        dateOfBirth: initial.studentDateOfBirth ?? "",
        gender: "male",
        bForm: "",
        classId: initial.intendedClassId ?? "",
        sectionId: "",
        rollNumber: "",
        admissionDate: today,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial.inquiryId]);

  const watchedClassId = form.watch("classId");
  const allClasses = classesQuery.data ?? [];
  const selectedClass = allClasses.find((c) => c.id === watchedClassId);
  const sections = selectedClass?.sections ?? [];

  async function onSubmit(values: FormValues) {
    try {
      const res = await convert.mutateAsync({
        inquiryId: initial.inquiryId,
        classId: String(values.classId),
        sectionId: String(values.sectionId),
        admissionDate: new Date(String(values.admissionDate)),
        studentFirstName: String(values.studentFirstName),
        studentLastName: String(values.studentLastName),
        dateOfBirth: new Date(String(values.dateOfBirth)),
        gender: values.gender,
        bForm: values.bForm ? String(values.bForm) : undefined,
      });
      toast.success("Inquiry converted. Welcome to the student list!");
      onOpenChange(false);
      await utils.admission.listInquiries.invalidate({
        branchId: initial.branchId,
      });
      await onConverted?.();
      router.push(
        `/b/${initial.branchId}/people/students/${res.student.id}`,
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Conversion failed");
    }
  }

  const submitting = form.formState.isSubmitting || convert.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Convert to student</DialogTitle>
          <DialogDescription>
            Confirm a class assignment and create the student record. The
            inquiry will be marked as admitted.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="grid max-h-[70vh] gap-4 overflow-y-auto pr-1"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="First name"
              error={form.formState.errors.studentFirstName?.message}
            >
              <Input {...form.register("studentFirstName")} />
            </Field>
            <Field
              label="Last name"
              error={form.formState.errors.studentLastName?.message}
            >
              <Input {...form.register("studentLastName")} />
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
              <select
                {...form.register("gender")}
                className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
              >
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </Field>
            <Field
              label="B-Form"
              hint="Optional"
              error={form.formState.errors.bForm?.message}
            >
              <Input
                {...form.register("bForm")}
                placeholder="35202-1234567-8"
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Class"
              error={form.formState.errors.classId?.message}
            >
              <select
                {...form.register("classId")}
                onChange={(e) => {
                  form.setValue("classId", e.target.value);
                  form.setValue("sectionId", "");
                }}
                className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
              >
                <option value="">—</option>
                {allClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label="Section"
              error={form.formState.errors.sectionId?.message}
            >
              <select
                {...form.register("sectionId")}
                disabled={!watchedClassId}
                className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:bg-background-subtle disabled:opacity-50"
              >
                <option value="">
                  {watchedClassId ? "—" : "Pick a class first"}
                </option>
                {sections.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Roll number"
              hint="Auto-assigned if blank"
              error={
                form.formState.errors.rollNumber?.message as string | undefined
              }
            >
              <Input
                type="number"
                min={1}
                max={10000}
                {...form.register("rollNumber")}
              />
            </Field>
            <Field
              label="Admission date"
              error={form.formState.errors.admissionDate?.message}
            >
              <Input type="date" {...form.register("admissionDate")} />
            </Field>
          </div>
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
            {submitting ? "Converting…" : "Convert to student"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
