// Single-page, multi-section staff add form. Submits to tRPC staff.create
// which writes the staff row (and optionally a Better-Auth user record) in
// one transaction. On success — if a login account was minted — the page
// shows the temp password modal once before redirecting to the profile.
"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import {
  Loader2,
  KeyRound,
  Copy,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ImagePlus,
} from "lucide-react";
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
import { SettingsSection } from "@/components/owner/settings/section";

const ID_RE = /^\d{5}-\d{7}-\d$/;

const DESIGNATIONS = [
  "Class Teacher",
  "Math Teacher",
  "Science Teacher",
  "English Teacher",
  "Principal",
  "Vice Principal",
  "Accountant",
  "Receptionist",
  "Coordinator",
  "Janitor",
  "Driver",
  "Security Guard",
  "Admin Officer",
];

const formSchema = z.object({
  firstName: z.string().trim().min(1, "Required").max(80),
  lastName: z.string().trim().min(1, "Required").max(80),
  dateOfBirth: z.string().optional(),
  gender: z.enum(["male", "female", "other"]).optional(),
  cnic: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || ID_RE.test(v), "Use the format XXXXX-XXXXXXX-X"),
  phonePrimary: z.string().trim().min(5, "Required").max(40),
  phoneSecondary: z.string().trim().max(40).optional(),
  email: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || /.+@.+\..+/.test(v), "Invalid email"),
  address: z.string().trim().max(500).optional(),
  designation: z.string().trim().min(1, "Required").max(80),
  department: z.string().trim().max(80).optional(),
  isTeaching: z.boolean(),
  joiningDate: z.string().min(1, "Required"),
  qualifications: z.string().trim().max(2000).optional(),
  salary: z
    .union([z.string(), z.number(), z.literal("")])
    .optional()
    .transform((v) => (v === "" || v == null ? "" : String(v))),
  bankAccount: z.string().trim().max(60).optional(),
  emergencyContact: z.string().trim().max(200).optional(),
  createLoginAccount: z.boolean().optional(),
});

type FormValues = z.input<typeof formSchema>;

export function StaffForm({ branchId }: { branchId: string }) {
  const router = useRouter();
  const create = trpc.staff.create.useMutation();

  const today = new Date().toISOString().slice(0, 10);
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      dateOfBirth: "",
      gender: undefined,
      cnic: "",
      phonePrimary: "",
      phoneSecondary: "",
      email: "",
      address: "",
      designation: "",
      department: "",
      isTeaching: true,
      joiningDate: today,
      qualifications: "",
      salary: "",
      bankAccount: "",
      emergencyContact: "",
      createLoginAccount: false,
    },
  });

  const [compensationOpen, setCompensationOpen] = React.useState(false);
  const [tempPasswordModal, setTempPasswordModal] = React.useState<{
    password: string;
    staffId: string;
  } | null>(null);
  const [copied, setCopied] = React.useState(false);

  const watchedEmail = form.watch("email");
  const watchedTeaching = form.watch("isTeaching");
  const showLoginToggle = !!watchedEmail && watchedTeaching;

  React.useEffect(() => {
    if (!showLoginToggle) form.setValue("createLoginAccount", false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showLoginToggle]);

  async function onSubmit(values: FormValues) {
    try {
      const salaryNum =
        values.salary && values.salary !== ""
          ? Number(values.salary)
          : undefined;
      if (salaryNum !== undefined && !Number.isFinite(salaryNum)) {
        toast.error("Salary must be a number");
        return;
      }

      const result = await create.mutateAsync({
        branchId,
        firstName: String(values.firstName),
        lastName: String(values.lastName),
        designation: String(values.designation),
        joiningDate: new Date(String(values.joiningDate)),
        phone: String(values.phonePrimary),
        isTeaching: !!values.isTeaching,
        gender: values.gender,
        dateOfBirth: values.dateOfBirth
          ? new Date(String(values.dateOfBirth))
          : undefined,
        cnic: values.cnic ? String(values.cnic) : undefined,
        email: values.email ? String(values.email) : undefined,
        address: values.address ? String(values.address) : undefined,
        qualifications: values.qualifications
          ? String(values.qualifications)
          : undefined,
        salary: salaryNum,
        bankAccount: values.bankAccount ? String(values.bankAccount) : undefined,
        department: values.department ? String(values.department) : undefined,
        emergencyContact: values.emergencyContact
          ? String(values.emergencyContact)
          : undefined,
        createLoginAccount: !!values.createLoginAccount,
      });
      toast.success("Staff added.");
      if (result.tempPassword) {
        setTempPasswordModal({
          password: result.tempPassword,
          staffId: result.staff.id,
        });
      } else {
        router.push(`/b/${branchId}/people/staff/${result.staff.id}`);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not add staff");
    }
  }

  async function copyPassword() {
    if (!tempPasswordModal) return;
    try {
      await navigator.clipboard.writeText(tempPasswordModal.password);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Copy failed — select and copy manually");
    }
  }

  function dismissPasswordModal() {
    if (!tempPasswordModal) return;
    const { staffId } = tempPasswordModal;
    setTempPasswordModal(null);
    router.push(`/b/${branchId}/people/staff/${staffId}`);
  }

  const submitting = form.formState.isSubmitting || create.isPending;

  return (
    <>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="grid gap-6"
        noValidate
      >
        {/* Section 1 — Personal info */}
        <SettingsSection
          title="Personal info"
          description="Basic identifiers and contact details."
        >
          <div className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="First name"
                error={form.formState.errors.firstName?.message}
              >
                <Input {...form.register("firstName")} placeholder="Aisha" />
              </Field>
              <Field
                label="Last name"
                error={form.formState.errors.lastName?.message}
              >
                <Input {...form.register("lastName")} placeholder="Khan" />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field
                label="Date of birth"
                hint="Optional"
                error={form.formState.errors.dateOfBirth?.message}
              >
                <Input type="date" {...form.register("dateOfBirth")} />
              </Field>
              <Field
                label="Gender"
                hint="Optional"
                error={form.formState.errors.gender?.message}
              >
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
              <Field
                label="CNIC"
                hint="Optional"
                error={form.formState.errors.cnic?.message}
              >
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-tertiary-foreground" />
                  <Input
                    {...form.register("cnic")}
                    placeholder="35202-1234567-8"
                    inputMode="numeric"
                    className="pl-8"
                  />
                </div>
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Phone (primary)"
                error={form.formState.errors.phonePrimary?.message}
              >
                <Input
                  {...form.register("phonePrimary")}
                  placeholder="0300-1234567"
                  inputMode="tel"
                />
              </Field>
              <Field
                label="Phone (secondary)"
                hint="Optional"
                error={form.formState.errors.phoneSecondary?.message}
              >
                <Input
                  {...form.register("phoneSecondary")}
                  inputMode="tel"
                />
              </Field>
            </div>
            <Field
              label="Email"
              hint="Optional — required to create login"
              error={form.formState.errors.email?.message}
            >
              <Input type="email" {...form.register("email")} />
            </Field>
            <Field
              label="Address"
              hint="Optional"
              error={form.formState.errors.address?.message}
            >
              <textarea
                {...form.register("address")}
                rows={2}
                placeholder="House #, street, area, city"
                className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
              />
            </Field>
            <div className="grid gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Photo
              </span>
              <div className="flex items-center gap-3 rounded-lg border border-dashed border-border-soft bg-background-subtle px-4 py-3 text-sm">
                <ImagePlus className="size-5 text-tertiary-foreground" />
                <div>
                  <p className="font-medium text-foreground">Photo upload</p>
                  <p className="text-xs text-muted-foreground">
                    Coming with the staff documents UI.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </SettingsSection>

        {/* Section 2 — Role & employment */}
        <SettingsSection
          title="Role & employment"
          description="What they do, when they joined."
        >
          <div className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Designation"
                error={form.formState.errors.designation?.message}
              >
                <Input
                  {...form.register("designation")}
                  list="staff-designations"
                  placeholder="e.g. Math Teacher"
                />
                <datalist id="staff-designations">
                  {DESIGNATIONS.map((d) => (
                    <option key={d} value={d} />
                  ))}
                </datalist>
              </Field>
              <Field
                label="Department"
                hint="Optional"
                error={form.formState.errors.department?.message}
              >
                <Input
                  {...form.register("department")}
                  placeholder="e.g. Science"
                />
              </Field>
            </div>
            <Field label="Type" error={form.formState.errors.isTeaching?.message}>
              <Controller
                control={form.control}
                name="isTeaching"
                render={({ field }) => (
                  <div className="grid grid-cols-2 gap-1.5 sm:max-w-md">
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
              <Field
                label="Joining date"
                error={form.formState.errors.joiningDate?.message}
              >
                <Input type="date" {...form.register("joiningDate")} />
              </Field>
            </div>
            <Field
              label="Qualifications"
              hint="Optional — list degrees, certifications"
              error={form.formState.errors.qualifications?.message}
            >
              <textarea
                {...form.register("qualifications")}
                rows={3}
                className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
                placeholder="MSc Mathematics, B.Ed, etc."
              />
            </Field>
          </div>
        </SettingsSection>

        {/* Section 3 — Compensation (collapsible) */}
        <section className="rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
          <button
            type="button"
            onClick={() => setCompensationOpen((o) => !o)}
            className="flex w-full items-center justify-between border-b border-border-soft px-5 py-4 text-left"
            aria-expanded={compensationOpen}
          >
            <div>
              <h2 className="text-base font-semibold tracking-tight text-foreground md:text-lg">
                Compensation
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Confidential. Visible to owners and HR only.
              </p>
            </div>
            {compensationOpen ? (
              <ChevronUp className="size-4 text-tertiary-foreground" />
            ) : (
              <ChevronDown className="size-4 text-tertiary-foreground" />
            )}
          </button>
          {compensationOpen && (
            <div className="px-5 py-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Salary (PKR)"
                  hint="Optional"
                  error={
                    form.formState.errors.salary?.message as string | undefined
                  }
                >
                  <Input
                    type="number"
                    step="0.01"
                    min={0}
                    {...form.register("salary")}
                    placeholder="50000"
                  />
                </Field>
                <Field
                  label="Bank account"
                  hint="Optional"
                  error={form.formState.errors.bankAccount?.message}
                >
                  <Input
                    {...form.register("bankAccount")}
                    placeholder="PK36 SCBL 0000 0011 2345 6702"
                  />
                </Field>
              </div>
            </div>
          )}
        </section>

        {/* Section 4 — Emergency contact */}
        <SettingsSection
          title="Emergency contact"
          description="Who to call if there's a problem."
        >
          <Field
            label="Emergency contact"
            hint="Name and phone"
            error={form.formState.errors.emergencyContact?.message}
          >
            <Input
              {...form.register("emergencyContact")}
              placeholder="Sister Sara — 0300-1234567"
            />
          </Field>
        </SettingsSection>

        {/* Section 5 — Login access */}
        {showLoginToggle && (
          <SettingsSection
            title="Login access"
            description="Mint a user account so this teacher can sign in."
          >
            <label className="flex items-start gap-3 rounded-lg border border-border-soft bg-background-subtle/40 p-3">
              <input
                type="checkbox"
                {...form.register("createLoginAccount")}
                className="mt-1 size-4 rounded border-input accent-primary-600"
              />
              <div>
                <p className="text-sm font-medium text-foreground">
                  Create user account so they can sign in.
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Recommended for teachers. They&apos;ll receive a temp
                  password.
                </p>
              </div>
            </label>
          </SettingsSection>
        )}

        <div className="sticky bottom-0 -mx-4 flex items-center justify-end gap-2 border-t border-border-soft bg-background-admin/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
          <Button
            type="button"
            variant="ghost"
            onClick={() => router.push(`/b/${branchId}/people/staff`)}
            disabled={submitting}
          >
            Cancel
          </Button>
          <Button type="submit" variant="action" disabled={submitting}>
            {submitting && <Loader2 className="size-4 animate-spin" />}
            {submitting ? "Adding…" : "Add staff"}
          </Button>
        </div>
      </form>

      <Dialog
        open={!!tempPasswordModal}
        onOpenChange={(o) => !o && dismissPasswordModal()}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Login created</DialogTitle>
            <DialogDescription>
              Hand this temporary password over once. The staff member should
              reset it after they sign in for the first time.
            </DialogDescription>
          </DialogHeader>
          {tempPasswordModal && (
            <div className="grid gap-3">
              <div className="flex items-center justify-between gap-2 rounded-lg border border-border-soft bg-background-subtle px-3 py-2">
                <code className="font-mono text-sm text-foreground">
                  {tempPasswordModal.password}
                </code>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={copyPassword}
                >
                  {copied ? (
                    <CheckCircle2 className="size-4 text-success-fg" />
                  ) : (
                    <Copy className="size-4" />
                  )}
                  {copied ? "Copied" : "Copy"}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                You won&apos;t see this password again.
              </p>
            </div>
          )}
          <DialogFooter className="-mx-4 -mb-4 px-4 py-3">
            <Button variant="action" onClick={dismissPasswordModal}>
              Done — go to profile
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
