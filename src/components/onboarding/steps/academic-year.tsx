// Step 4 — academic year + exam model + default grading scale. The exam
// model picker is radio cards with descriptions; the grading scale dropdown
// is populated from onboarding.listSystemGradingScales.
"use client";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, ArrowLeft } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { WizardShell } from "../wizard-shell";
import { Field } from "../field";
import {
  saveAcademicYearSchema,
  EXAM_MODELS,
  type SaveAcademicYearInput,
  type ExamModel,
} from "@/lib/onboarding-schemas";

const EXAM_MODEL_DESCRIPTIONS: Record<ExamModel, { title: string; body: string }> = {
  annual: { title: "Annual", body: "One final exam at year-end." },
  term_with_final: {
    title: "Term + Final",
    body: "Two/three terms with a separate annual final.",
  },
  term_weighted: {
    title: "Term-weighted",
    body: "Terms only, last term acts as final.",
  },
  semester: {
    title: "Semester",
    body: "Two semesters per year (typical for colleges/universities).",
  },
  continuous: {
    title: "Continuous Assessment",
    body: "Multiple components throughout (Cambridge/IB style).",
  },
};

export function AcademicYearStep({
  initial,
  onBack,
  onNext,
}: {
  initial?: {
    name?: string | null;
    startDate?: string | null;
    endDate?: string | null;
    examModel?: string | null;
    defaultGradingScaleId?: string | null;
  };
  onBack: () => void;
  onNext: () => Promise<void>;
}) {
  const scalesQuery = trpc.onboarding.listSystemGradingScales.useQuery();
  const mut = trpc.onboarding.saveAcademicYear.useMutation();

  const {
    register,
    handleSubmit,
    setValue,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<SaveAcademicYearInput>({
    resolver: zodResolver(saveAcademicYearSchema),
    defaultValues: {
      name: initial?.name ?? "2026–2027",
      startDate: initial?.startDate ?? "2026-07-01",
      endDate: initial?.endDate ?? "2027-06-30",
      examModel: (initial?.examModel as ExamModel) ?? "term_with_final",
      defaultGradingScaleCode:
        // resolved later when scales load; default to the IBCC scale code
        // if we can't find a match yet.
        "ibcc_10pt",
    },
  });

  // Once scales load, set the default code from the institution's previously
  // saved scale id (if any) by mapping back to its code.
  if (scalesQuery.data && initial?.defaultGradingScaleId) {
    const match = scalesQuery.data.find((s) => s.id === initial.defaultGradingScaleId);
    if (match && watch("defaultGradingScaleCode") !== match.code) {
      setValue("defaultGradingScaleCode", match.code);
    }
  }

  const watchedExamModel = watch("examModel");
  const watchedScaleCode = watch("defaultGradingScaleCode");

  return (
    <WizardShell
      step={4}
      heading="Academic year & exam model"
      subheading="This drives your exam terms, result cards, and how marks roll up at the end of the year."
      footer={
        <>
          <Button variant="ghost" onClick={onBack}>
            <ArrowLeft className="size-4" /> Back
          </Button>
          <Button
            variant="action"
            size="lg"
            disabled={isSubmitting}
            onClick={handleSubmit(async (values) => {
              try {
                await mut.mutateAsync(values);
                await onNext();
              } catch (e) {
                setError("root", {
                  type: "server",
                  message: e instanceof Error ? e.message : "Save failed",
                });
              }
            })}
          >
            {isSubmitting ? "Saving…" : "Continue"}
            <ArrowRight className="size-4" />
          </Button>
        </>
      }
    >
      <div className="grid gap-5">
        <Field label="Academic year name" error={errors.name?.message}>
          <Input {...register("name")} />
        </Field>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Start date" error={errors.startDate?.message}>
            <Input type="date" {...register("startDate")} />
          </Field>
          <Field label="End date" error={errors.endDate?.message}>
            <Input type="date" {...register("endDate")} />
          </Field>
        </div>

        <Field label="Exam model" error={errors.examModel?.message}>
          <div className="grid gap-2">
            {EXAM_MODELS.map((m) => {
              const meta = EXAM_MODEL_DESCRIPTIONS[m];
              const active = watchedExamModel === m;
              return (
                <button
                  type="button"
                  key={m}
                  onClick={() => setValue("examModel", m)}
                  className={cn(
                    "rounded-lg border px-4 py-3 text-left transition",
                    active
                      ? "border-primary-600 bg-primary-50/60"
                      : "border-border-soft bg-card hover:border-primary-200",
                  )}
                >
                  <p className="text-sm font-semibold text-foreground">{meta.title}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{meta.body}</p>
                </button>
              );
            })}
          </div>
        </Field>

        <Field label="Default grading scale" error={errors.defaultGradingScaleCode?.message}>
          <select
            value={watchedScaleCode}
            onChange={(e) => setValue("defaultGradingScaleCode", e.target.value)}
            className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
          >
            {scalesQuery.data?.map((s) => (
              <option key={s.id} value={s.code}>
                {s.name}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-muted-foreground">
            Customisable later from <code className="font-mono">/admin/grading-scales</code>.
          </p>
        </Field>

        {errors.root?.message && (
          <p className="rounded-md bg-danger-bg px-3 py-2 text-sm text-danger-fg">
            {errors.root.message}
          </p>
        )}
      </div>
    </WizardShell>
  );
}
