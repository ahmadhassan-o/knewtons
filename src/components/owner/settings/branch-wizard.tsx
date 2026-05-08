// 4-step wizard for creating a new branch + seeding its class structure.
// Step 1 commits the branch to the DB; the remaining steps optionally
// layer on classes via class.bulkCreate. If the user abandons after
// step 1, the branch exists with no classes — exactly the same shape
// the "Skip for now" path produces, so nothing special is needed for
// abandonment recovery.
//
// Visual chrome mirrors the onboarding wizard from prompt 6 (cream page,
// white centred card, four-dot progress strip), but inlined here because
// the onboarding ProgressDots is hard-coded to seven steps and this
// wizard only has four.
"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm, useFieldArray, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  ArrowRight,
  ArrowLeft,
  Check,
  CheckCircle2,
  Building2,
  Plus,
  Trash2,
  Loader2,
  Sparkles,
  Pencil,
  CircleSlash,
  ChevronRight,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Logo } from "@/components/brand/logo";
import { Field } from "@/components/onboarding/field";
import { CLASS_PRESETS, type ClassPreset } from "@/lib/class-presets";

type Step = 1 | 2 | 3 | 4;
type Choice = "preset" | "custom" | "skip";

type CreatedBranch = {
  id: string;
  name: string;
  code: string;
  address: string | null;
};

const TOTAL_STEPS = 4;

// ─── step 1 schema ────────────────────────────────────────────────────────

const codeSchema = z
  .string()
  .trim()
  .min(2)
  .max(10)
  .regex(/^[A-Z0-9]+$/, "Uppercase letters and digits only")
  .or(z.literal(""));

const branchInfoSchema = z
  .object({
    name: z.string().trim().min(2, "Name is required").max(80),
    code: codeSchema,
    address: z.string().trim().min(2, "Address is required").max(500),
    phone: z.string().trim().max(40).optional().or(z.literal("")),
    email: z.string().email("Enter a valid email").optional().or(z.literal("")),
    headUserId: z.string().nullable().optional(),
    type: z.enum(["school", "college"]).default("school"),
    loginEmail: z
      .string()
      .email("Enter a valid email for branch sign-in")
      .min(1, "Branch sign-in email is required"),
    loginPassword: z
      .string()
      .min(8, "At least 8 characters")
      .max(200),
  });
type BranchInfoValues = z.input<typeof branchInfoSchema>;

function deriveCode(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("")
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 4) || "BR"
  );
}

// ─── step 3 (custom) schema ───────────────────────────────────────────────

const customClassRowSchema = z.object({
  name: z.string().trim().min(1, "Required").max(50),
  level: z
    .union([z.string(), z.number()])
    .transform((v) => Number(v))
    .pipe(z.number().int().min(0).max(30)),
  shift: z.enum(["morning", "evening", "all_day"]),
  // Comma-separated input ("A, B, C") — parsed at submit time.
  sectionsRaw: z
    .string()
    .trim()
    .min(1, "At least one section (comma-separated, e.g. A, B)")
    .refine((v) => parseSections(v).length > 0, "Add at least one section")
    .refine((v) => {
      const parsed = parseSections(v);
      return new Set(parsed.map((s) => s.toLowerCase())).size === parsed.length;
    }, "Section names must be unique"),
});

const customFormSchema = z.object({
  rows: z.array(customClassRowSchema).min(1, "Add at least one class"),
});
type CustomFormValues = z.input<typeof customFormSchema>;

function parseSections(raw: string): string[] {
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 26);
}

// ──────────────────────────────────────────────────────────────────────────

export function BranchWizard() {
  const router = useRouter();
  const [step, setStep] = React.useState<Step>(1);
  const [created, setCreated] = React.useState<CreatedBranch | null>(null);
  const [choice, setChoice] = React.useState<Choice | null>(null);
  const [classCount, setClassCount] = React.useState(0);

  return (
    <main className="flex min-h-screen flex-1 flex-col items-center justify-start bg-background px-4 py-8 sm:py-12">
      <div className="mb-6 sm:mb-8">
        <Logo size="lg" href="/branches" />
      </div>
      <div className="w-full max-w-[640px]">
        <ProgressStrip current={step - 1} total={TOTAL_STEPS} />
        <div className="mx-auto mt-6 rounded-2xl border border-border-soft bg-card p-6 shadow-[0_8px_30px_-20px_rgba(20,26,16,0.18)] sm:p-8">
          <p className="text-[12px] font-medium uppercase tracking-[0.1em] text-primary-700">
            Step {step} of {TOTAL_STEPS}
          </p>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={step}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            >
              {step === 1 && (
                <Step1BranchInfo
                  onCreated={(branch) => {
                    setCreated(branch);
                    setStep(2);
                  }}
                />
              )}
              {step === 2 && created && (
                <Step2Choice
                  branchName={created.name}
                  choice={choice}
                  setChoice={setChoice}
                  onBack={() => router.push("/settings/branches")}
                  onContinue={() => {
                    if (choice === "skip") setStep(4);
                    else setStep(3);
                  }}
                />
              )}
              {step === 3 && created && choice === "preset" && (
                <Step3Preset
                  branchId={created.id}
                  onBack={() => setStep(2)}
                  onApplied={(count) => {
                    setClassCount(count);
                    setStep(4);
                  }}
                />
              )}
              {step === 3 && created && choice === "custom" && (
                <Step3Custom
                  branchId={created.id}
                  onBack={() => setStep(2)}
                  onApplied={(count) => {
                    setClassCount(count);
                    setStep(4);
                  }}
                />
              )}
              {step === 4 && created && (
                <Step4Done
                  branch={created}
                  classCount={classCount}
                  onGoToBranch={() =>
                    router.push(`/b/${created.id}/dashboard`)
                  }
                />
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </main>
  );
}

// ─── progress strip ───────────────────────────────────────────────────────

function ProgressStrip({ current, total }: { current: number; total: number }) {
  return (
    <div
      className="flex items-center justify-center gap-2"
      aria-label={`Step ${current + 1} of ${total}`}
    >
      {Array.from({ length: total }).map((_, i) => {
        const state = i < current ? "done" : i === current ? "current" : "future";
        return (
          <motion.span
            key={i}
            layout
            initial={false}
            animate={{
              width: state === "current" ? 24 : 8,
              opacity: state === "future" ? 0.6 : 1,
            }}
            transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
            className={cn(
              "h-2 rounded-full",
              state === "done" && "bg-primary-400",
              state === "current" && "bg-primary-700",
              state === "future" && "bg-primary-100",
            )}
          />
        );
      })}
    </div>
  );
}

// ─── step 1 ───────────────────────────────────────────────────────────────

function Step1BranchInfo({
  onCreated,
}: {
  onCreated: (branch: CreatedBranch) => void;
}) {
  const create = trpc.branch.create.useMutation();
  const teamQuery = trpc.team.list.useQuery({ includePending: false });
  const members = (teamQuery.data?.active ?? []).map((row) => ({
    id: row.user.id,
    name: row.user.name,
    email: row.user.email,
  }));

  const form = useForm<BranchInfoValues>({
    resolver: zodResolver(branchInfoSchema),
    defaultValues: {
      name: "",
      code: "",
      address: "",
      phone: "",
      email: "",
      headUserId: null,
      type: "school",
      loginEmail: "",
      loginPassword: "",
    },
  });

  const watchedHead = form.watch("headUserId");
  const watchedName = form.watch("name");
  const watchedCode = form.watch("code");
  const watchedType = form.watch("type");

  async function onSubmit(values: BranchInfoValues) {
    try {
      const created = await create.mutateAsync({
        name: values.name,
        code: values.code || undefined,
        address: values.address,
        phone: values.phone || undefined,
        email: values.email || undefined,
        headUserId: values.headUserId ?? null,
        type: values.type,
        loginEmail: values.loginEmail,
        loginPassword: values.loginPassword,
      });
      toast.success("Branch added.");
      onCreated({
        id: created.id,
        name: created.name,
        code: created.code,
        address: created.address,
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not create branch.");
    }
  }

  const submitting = form.formState.isSubmitting || create.isPending;

  return (
    <>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-foreground md:text-3xl">
        Branch info
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground md:text-base">
        Give the branch a name, address, and optional contact info. You can
        edit these later from settings.
      </p>

      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="mt-6 grid gap-4"
      >
        <Field label="Branch name" error={form.formState.errors.name?.message}>
          <Input
            {...form.register("name")}
            placeholder="Johar Town Campus"
            autoComplete="off"
            onChange={(e) => {
              const v = e.target.value;
              form.setValue("name", v, { shouldDirty: true });
              if (!watchedCode || watchedCode === deriveCode(watchedName)) {
                form.setValue("code", deriveCode(v), { shouldDirty: true });
              }
            }}
          />
        </Field>

        <Field
          label="Short code"
          hint="Auto-generated; editable. 2–10 uppercase chars."
          error={form.formState.errors.code?.message}
        >
          <Input
            {...form.register("code")}
            onChange={(e) =>
              form.setValue("code", e.target.value.toUpperCase(), {
                shouldDirty: true,
              })
            }
            className="font-mono"
            placeholder="JTC"
          />
        </Field>

        <Field label="Address" error={form.formState.errors.address?.message}>
          <textarea
            {...form.register("address")}
            rows={2}
            placeholder="Block J, Johar Town, Lahore"
            className="min-h-[60px] w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 aria-invalid:border-danger"
          />
        </Field>

        <Field
          label="Type"
          hint="Schools track per-month unpaid receipts; colleges support installment plans (monthly, quarterly, custom). This cannot be changed later without super admin override."
          error={form.formState.errors.type?.message}
        >
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { v: "school", label: "School" },
                { v: "college", label: "College" },
              ] as const
            ).map((o) => (
              <button
                key={o.v}
                type="button"
                onClick={() =>
                  form.setValue("type", o.v, { shouldDirty: true })
                }
                className={cn(
                  "rounded-lg border px-3 py-2 text-sm font-medium transition",
                  watchedType === o.v
                    ? "border-primary-600 bg-primary-50 text-primary-700"
                    : "border-border-soft bg-card text-muted-foreground hover:border-primary-200",
                )}
              >
                {o.label}
              </button>
            ))}
          </div>
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Phone" hint="Optional" error={form.formState.errors.phone?.message}>
            <Input {...form.register("phone")} placeholder="+92 42 35777000" />
          </Field>
          <Field label="Email" hint="Optional" error={form.formState.errors.email?.message}>
            <Input
              type="email"
              {...form.register("email")}
              placeholder="branch@example.com"
            />
          </Field>
        </div>

        <div className="rounded-lg border border-border-soft bg-background-subtle/50 p-3">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Branch sign-in
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            The branch admin uses these to sign in at{" "}
            <span className="font-mono text-foreground">/sign-in/branch</span>.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field
              label="Login email"
              error={form.formState.errors.loginEmail?.message}
            >
              <Input
                type="email"
                {...form.register("loginEmail")}
                placeholder="head-office@abcschool.com"
                autoComplete="off"
              />
            </Field>
            <Field
              label="Login password"
              hint="At least 8 characters"
              error={form.formState.errors.loginPassword?.message}
            >
              <Input
                type="password"
                {...form.register("loginPassword")}
                placeholder="••••••••"
                autoComplete="new-password"
              />
            </Field>
          </div>
        </div>

        <Field label="Head" hint="Optional">
          {teamQuery.isLoading ? (
            <p className="text-xs text-muted-foreground">Loading team members…</p>
          ) : members.length === 0 ? (
            <p className="rounded-md border border-dashed border-border-soft bg-background-subtle px-3 py-2 text-xs text-muted-foreground">
              No team members yet — you can assign a head later from settings.
            </p>
          ) : (
            <select
              value={watchedHead ?? ""}
              onChange={(e) =>
                form.setValue("headUserId", e.target.value || null, {
                  shouldDirty: true,
                })
              }
              className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
            >
              <option value="">— Not assigned —</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} · {m.email}
                </option>
              ))}
            </select>
          )}
        </Field>
      </form>

      <div className="mt-8 flex items-center justify-between gap-3 border-t border-border-soft pt-6">
        <Button variant="ghost" asChild>
          <Link href="/settings/branches">
            <ArrowLeft className="size-4" /> Cancel
          </Link>
        </Button>
        <Button
          variant="action"
          size="lg"
          disabled={submitting}
          onClick={form.handleSubmit(onSubmit)}
        >
          {submitting && <Loader2 className="size-4 animate-spin" />}
          {submitting ? "Creating…" : "Continue"}
          {!submitting && <ArrowRight className="size-4" />}
        </Button>
      </div>
    </>
  );
}

// ─── step 2 ───────────────────────────────────────────────────────────────

function Step2Choice({
  branchName,
  choice,
  setChoice,
  onBack,
  onContinue,
}: {
  branchName: string;
  choice: Choice | null;
  setChoice: (c: Choice) => void;
  onBack: () => void;
  onContinue: () => void;
}) {
  const cards: Array<{
    id: Choice;
    title: string;
    description: string;
    icon: React.ReactNode;
  }> = [
    {
      id: "preset",
      title: "Use a preset",
      description: "Quick-start with a typical Pakistani school structure.",
      icon: <Sparkles className="size-5" />,
    },
    {
      id: "custom",
      title: "Configure custom classes",
      description: "Define your classes one by one.",
      icon: <Pencil className="size-5" />,
    },
    {
      id: "skip",
      title: "Skip for now",
      description: "Branch starts empty. Add classes later from settings.",
      icon: <CircleSlash className="size-5" />,
    },
  ];

  return (
    <>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-foreground md:text-3xl">
        How would you like to set up classes?
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground md:text-base">
        <span className="font-medium text-foreground">{branchName}</span> is
        ready. Pick how you want to seed its class structure — you can change
        anything later.
      </p>

      <div className="mt-6 grid gap-3">
        {cards.map((c) => {
          const selected = choice === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setChoice(c.id)}
              className={cn(
                "group flex items-start gap-4 rounded-xl border bg-card p-4 text-left transition hover:-translate-y-px",
                selected
                  ? "border-primary-600 ring-2 ring-primary-600/20"
                  : "border-border-soft hover:border-primary-300",
              )}
            >
              <span
                className={cn(
                  "grid size-10 shrink-0 place-items-center rounded-lg",
                  selected
                    ? "bg-primary-600 text-primary-foreground"
                    : "bg-primary-100 text-primary-700",
                )}
              >
                {c.icon}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-foreground">{c.title}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {c.description}
                </p>
              </div>
              <span
                className={cn(
                  "mt-1 grid size-5 shrink-0 place-items-center rounded-full border-2 transition",
                  selected
                    ? "border-primary-600 bg-primary-600 text-primary-foreground"
                    : "border-border-soft bg-card text-transparent",
                )}
                aria-hidden
              >
                <Check className="size-3" />
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-8 flex items-center justify-between gap-3 border-t border-border-soft pt-6">
        <Button variant="ghost" onClick={onBack}>
          <ArrowLeft className="size-4" /> Exit
        </Button>
        <Button
          variant="action"
          size="lg"
          disabled={choice === null}
          onClick={onContinue}
        >
          Continue
          <ArrowRight className="size-4" />
        </Button>
      </div>
    </>
  );
}

// ─── step 3 — preset picker ───────────────────────────────────────────────

function Step3Preset({
  branchId,
  onBack,
  onApplied,
}: {
  branchId: string;
  onBack: () => void;
  onApplied: (count: number) => void;
}) {
  const bulkCreate = trpc.class.bulkCreate.useMutation();
  const [selectedId, setSelectedId] = React.useState<string>(
    CLASS_PRESETS[0]?.id ?? "",
  );
  const selected: ClassPreset | undefined = React.useMemo(
    () => CLASS_PRESETS.find((p) => p.id === selectedId),
    [selectedId],
  );

  async function apply() {
    if (!selected) return;
    try {
      const res = await bulkCreate.mutateAsync({
        branchId,
        classes: selected.classes.map((c) => ({
          name: c.name,
          level: c.level,
          shift: c.shift ?? "all_day",
          sections: c.sections.map((s) => ({
            name: s.name,
            ...(s.capacity != null ? { capacity: s.capacity } : {}),
          })),
        })),
      });
      toast.success(
        `Created ${res.count} ${res.count === 1 ? "class" : "classes"}.`,
      );
      onApplied(res.count);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not apply preset.");
    }
  }

  return (
    <>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-foreground md:text-3xl">
        Pick a preset
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground md:text-base">
        Tap a preset to expand it. You can edit or delete any of the created
        classes later.
      </p>

      <div className="mt-6 grid gap-3">
        {CLASS_PRESETS.map((preset) => {
          const isOpen = preset.id === selectedId;
          return (
            <div
              key={preset.id}
              className={cn(
                "rounded-xl border bg-card transition",
                isOpen
                  ? "border-primary-600 shadow-[0_1px_0_rgba(20,26,16,0.03)]"
                  : "border-border-soft hover:border-primary-300",
              )}
            >
              <button
                type="button"
                onClick={() => setSelectedId(preset.id)}
                className="flex w-full items-start gap-3 p-4 text-left"
              >
                <span
                  className={cn(
                    "mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg",
                    isOpen
                      ? "bg-primary-600 text-primary-foreground"
                      : "bg-primary-100 text-primary-700",
                  )}
                >
                  <Sparkles className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-foreground">
                      {preset.name}
                    </p>
                    <span className="rounded bg-primary-100 px-1.5 py-0.5 text-[10px] font-semibold text-primary-700 tabular-nums">
                      {preset.classes.length}{" "}
                      {preset.classes.length === 1 ? "class" : "classes"}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {preset.description}
                  </p>
                </div>
                <ChevronRight
                  className={cn(
                    "mt-1 size-4 transition",
                    isOpen
                      ? "rotate-90 text-primary-600"
                      : "text-tertiary-foreground",
                  )}
                />
              </button>
              {isOpen && (
                <ul className="mx-4 mb-4 max-h-[260px] space-y-1 overflow-y-auto rounded-lg border border-border-soft bg-background-subtle p-2 text-xs">
                  {preset.classes.map((c, i) => (
                    <li
                      key={`${c.name}-${i}`}
                      className="flex items-center justify-between gap-2 rounded-md bg-card px-2 py-1.5"
                    >
                      <span className="truncate text-foreground">{c.name}</span>
                      <span className="shrink-0 text-tertiary-foreground">
                        {c.sections.map((s) => s.name).join(", ")}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-8 flex items-center justify-between gap-3 border-t border-border-soft pt-6">
        <Button variant="ghost" onClick={onBack} disabled={bulkCreate.isPending}>
          <ArrowLeft className="size-4" /> Back
        </Button>
        <Button
          variant="action"
          size="lg"
          disabled={!selected || bulkCreate.isPending}
          onClick={apply}
        >
          {bulkCreate.isPending && <Loader2 className="size-4 animate-spin" />}
          {bulkCreate.isPending ? "Applying…" : "Apply this preset"}
          {!bulkCreate.isPending && <ArrowRight className="size-4" />}
        </Button>
      </div>
    </>
  );
}

// ─── step 3 — custom classes ──────────────────────────────────────────────

function Step3Custom({
  branchId,
  onBack,
  onApplied,
}: {
  branchId: string;
  onBack: () => void;
  onApplied: (count: number) => void;
}) {
  const bulkCreate = trpc.class.bulkCreate.useMutation();

  const form = useForm<CustomFormValues>({
    resolver: zodResolver(customFormSchema),
    defaultValues: {
      rows: [{ name: "Class 1", level: 1, shift: "all_day", sectionsRaw: "A" }],
    },
  });
  const rowsArray = useFieldArray({ control: form.control, name: "rows" });

  async function onSubmit(values: CustomFormValues) {
    try {
      const payload = values.rows.map((r) => ({
        name: String(r.name),
        level: Number(r.level),
        shift: r.shift,
        sections: parseSections(r.sectionsRaw).map((name) => ({ name })),
      }));
      const res = await bulkCreate.mutateAsync({ branchId, classes: payload });
      toast.success(
        `Created ${res.count} ${res.count === 1 ? "class" : "classes"}.`,
      );
      onApplied(res.count);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not create classes.");
    }
  }

  const submitting = form.formState.isSubmitting || bulkCreate.isPending;

  return (
    <>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-foreground md:text-3xl">
        Define your classes
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground md:text-base">
        Add one row per class. Use the sections field for parallel sections —
        e.g. <span className="font-mono">A, B, C</span>.
      </p>

      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="mt-6 grid max-h-[55vh] gap-3 overflow-y-auto"
      >
        {rowsArray.fields.map((field, i) => {
          const errs = form.formState.errors.rows?.[i];
          return (
            <div
              key={field.id}
              className="rounded-xl border border-border-soft bg-card p-3"
            >
              <div className="grid gap-2 sm:grid-cols-[1fr_80px_120px_auto]">
                <div>
                  <Input
                    {...form.register(`rows.${i}.name` as const)}
                    placeholder="Class name"
                    aria-invalid={!!errs?.name}
                  />
                  {errs?.name?.message && (
                    <p className="mt-1 text-[11px] text-danger-fg">
                      {errs.name.message}
                    </p>
                  )}
                </div>
                <div>
                  <Input
                    type="number"
                    min={0}
                    max={30}
                    {...form.register(`rows.${i}.level` as const)}
                    placeholder="Level"
                  />
                  {errs?.level?.message && (
                    <p className="mt-1 text-[11px] text-danger-fg">
                      {errs.level.message as string}
                    </p>
                  )}
                </div>
                <div>
                  <Controller
                    control={form.control}
                    name={`rows.${i}.shift` as const}
                    render={({ field: f }) => (
                      <select
                        value={f.value}
                        onChange={(e) =>
                          f.onChange(
                            e.target.value as "morning" | "evening" | "all_day",
                          )
                        }
                        className="h-9 w-full rounded-lg border border-input bg-card px-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
                      >
                        <option value="all_day">All day</option>
                        <option value="morning">Morning</option>
                        <option value="evening">Evening</option>
                      </select>
                    )}
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => rowsArray.remove(i)}
                  disabled={rowsArray.fields.length <= 1}
                  aria-label="Remove class"
                  className="self-center"
                >
                  <Trash2 className="size-4 text-danger-fg" />
                </Button>
              </div>
              <div className="mt-2">
                <Input
                  {...form.register(`rows.${i}.sectionsRaw` as const)}
                  placeholder="Sections (e.g. A, B, C)"
                  aria-invalid={!!errs?.sectionsRaw}
                />
                {errs?.sectionsRaw?.message && (
                  <p className="mt-1 text-[11px] text-danger-fg">
                    {errs.sectionsRaw.message}
                  </p>
                )}
              </div>
            </div>
          );
        })}

        {form.formState.errors.rows?.message && (
          <p className="text-xs text-danger-fg">
            {form.formState.errors.rows.message as string}
          </p>
        )}

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            rowsArray.append({
              name: "",
              level: 1,
              shift: "all_day",
              sectionsRaw: "A",
            })
          }
          className="self-start"
        >
          <Plus className="size-4" /> Add another class
        </Button>
      </form>

      <div className="mt-8 flex items-center justify-between gap-3 border-t border-border-soft pt-6">
        <Button variant="ghost" onClick={onBack} disabled={submitting}>
          <ArrowLeft className="size-4" /> Back
        </Button>
        <Button
          variant="action"
          size="lg"
          disabled={submitting}
          onClick={form.handleSubmit(onSubmit)}
        >
          {submitting && <Loader2 className="size-4 animate-spin" />}
          {submitting ? "Creating…" : "Create classes & continue"}
          {!submitting && <ArrowRight className="size-4" />}
        </Button>
      </div>
    </>
  );
}

// ─── step 4 ───────────────────────────────────────────────────────────────

function Step4Done({
  branch,
  classCount,
  onGoToBranch,
}: {
  branch: CreatedBranch;
  classCount: number;
  onGoToBranch: () => void;
}) {
  return (
    <div className="text-center">
      <motion.div
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        className="mx-auto grid size-16 place-items-center rounded-full bg-primary-100 text-primary-700"
      >
        <CheckCircle2 className="size-9" />
      </motion.div>

      <h1 className="mt-5 text-2xl font-bold tracking-tight text-foreground md:text-3xl">
        Branch created!
      </h1>

      <div className="mx-auto mt-6 max-w-md rounded-xl border border-border-soft bg-background-subtle p-4 text-left">
        <div className="flex items-start gap-3">
          <Building2 className="mt-0.5 size-4 shrink-0 text-primary-700" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-foreground">
                {branch.name}
              </p>
              <span className="rounded bg-primary-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-primary-700">
                {branch.code}
              </span>
            </div>
            {branch.address && (
              <p className="mt-1 text-xs text-muted-foreground">
                {branch.address}
              </p>
            )}
            <p className="mt-2 text-xs text-tertiary-foreground">
              {classCount > 0
                ? `${classCount} ${classCount === 1 ? "class" : "classes"} created`
                : "No classes yet — set up later from branch settings."}
            </p>
          </div>
        </div>
      </div>

      <Button
        variant="action"
        size="lg"
        onClick={onGoToBranch}
        className="mt-6"
      >
        Go to branch dashboard
        <ArrowRight className="size-4" />
      </Button>
    </div>
  );
}
