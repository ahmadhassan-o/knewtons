// Edit a staff member's personal + role details. Branch transfer and
// status changes have their own dialogs. Calls tRPC staff.update with the
// fields that changed.
"use client";
import * as React from "react";
import { useForm, Controller } from "react-hook-form";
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

const ID_RE = /^\d{5}-\d{7}-\d$/;

const formSchema = z.object({
  firstName: z.string().trim().min(1, "Required").max(80),
  lastName: z.string().trim().min(1, "Required").max(80),
  designation: z.string().trim().min(1, "Required").max(80),
  department: z.string().trim().max(80).optional(),
  isTeaching: z.boolean(),
  phone: z.string().trim().min(5, "Required").max(40),
  email: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || /.+@.+\..+/.test(v), "Invalid email"),
  cnic: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || ID_RE.test(v), "Use the format XXXXX-XXXXXXX-X"),
  dateOfBirth: z.string().optional(),
  gender: z.enum(["male", "female", "other"]).optional(),
  address: z.string().trim().max(500).optional(),
  qualifications: z.string().trim().max(2000).optional(),
  emergencyContact: z.string().trim().max(200).optional(),
});

type FormValues = z.input<typeof formSchema>;

export type StaffEditValues = {
  firstName: string;
  lastName: string;
  designation: string;
  department: string | null;
  isTeaching: boolean;
  phone: string;
  email: string | null;
  cnic: string | null;
  dateOfBirth: string | null;
  gender: "male" | "female" | "other" | null;
  address: string | null;
  qualifications: string | null;
  emergencyContact: string | null;
};

export function StaffEditDialog({
  open,
  onOpenChange,
  staffId,
  initial,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  staffId: string;
  initial: StaffEditValues;
  onSaved?: () => void | Promise<void>;
}) {
  const update = trpc.staff.update.useMutation();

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
        id: staffId,
        firstName: String(values.firstName),
        lastName: String(values.lastName),
        designation: String(values.designation),
        department: values.department ? String(values.department) : null,
        isTeaching: !!values.isTeaching,
        phone: String(values.phone),
        email: values.email ? String(values.email) : null,
        cnic: values.cnic ? String(values.cnic) : null,
        dateOfBirth: values.dateOfBirth
          ? new Date(String(values.dateOfBirth))
          : null,
        gender: values.gender ?? null,
        address: values.address ? String(values.address) : null,
        qualifications: values.qualifications
          ? String(values.qualifications)
          : null,
        emergencyContact: values.emergencyContact
          ? String(values.emergencyContact)
          : null,
      });
      toast.success("Staff updated.");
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
          <DialogTitle>Edit staff</DialogTitle>
          <DialogDescription>
            Update personal details and role. Branch transfer and status
            changes have their own flows.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="grid max-h-[70vh] gap-4 overflow-y-auto pr-1"
        >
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
              label="Designation"
              error={form.formState.errors.designation?.message}
            >
              <Input {...form.register("designation")} />
            </Field>
            <Field
              label="Department"
              error={form.formState.errors.department?.message}
            >
              <Input {...form.register("department")} />
            </Field>
          </div>
          <Field label="Type" error={form.formState.errors.isTeaching?.message}>
            <Controller
              control={form.control}
              name="isTeaching"
              render={({ field }) => (
                <div className="grid grid-cols-2 gap-1.5 sm:max-w-xs">
                  {[
                    { v: true, label: "Teaching" },
                    { v: false, label: "Non-teaching" },
                  ].map((o) => (
                    <button
                      key={String(o.v)}
                      type="button"
                      onClick={() => field.onChange(o.v)}
                      className={cn(
                        "rounded-lg border px-3 py-2 text-sm font-medium transition",
                        field.value === o.v
                          ? "border-primary-600 bg-primary-50 text-primary-700"
                          : "border-border-soft bg-card text-muted-foreground hover:border-primary-200",
                      )}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              )}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Phone" error={form.formState.errors.phone?.message}>
              <Input {...form.register("phone")} inputMode="tel" />
            </Field>
            <Field label="Email" error={form.formState.errors.email?.message}>
              <Input type="email" {...form.register("email")} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="CNIC" error={form.formState.errors.cnic?.message}>
              <Input
                {...form.register("cnic")}
                placeholder="35202-1234567-8"
                inputMode="numeric"
              />
            </Field>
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
                <option value="">—</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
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
            label="Qualifications"
            error={form.formState.errors.qualifications?.message}
          >
            <textarea
              {...form.register("qualifications")}
              rows={3}
              className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
            />
          </Field>
          <Field
            label="Emergency contact"
            hint="Name + phone"
            error={form.formState.errors.emergencyContact?.message}
          >
            <Input {...form.register("emergencyContact")} />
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

function toFormDefaults(initial: StaffEditValues): FormValues {
  return {
    firstName: initial.firstName,
    lastName: initial.lastName,
    designation: initial.designation,
    department: initial.department ?? "",
    isTeaching: initial.isTeaching,
    phone: initial.phone,
    email: initial.email ?? "",
    cnic: initial.cnic ?? "",
    dateOfBirth: initial.dateOfBirth ?? "",
    gender: initial.gender ?? undefined,
    address: initial.address ?? "",
    qualifications: initial.qualifications ?? "",
    emergencyContact: initial.emergencyContact ?? "",
  };
}
