// Multi-step exam creation wizard. Steps:
//   1. Basic info (name, type, term, weight, dates)
//   2. Pick classes (multi-select from this branch's active classes)
//   3. Configure subjects per class — defaults loaded from
//      class_subjects (max/passing). Per-row overrides + "apply same
//      config to all classes" shortcut.
//   4. Review + create.
"use client";
import * as React from "react";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  Loader2,
  Plus,
  Wand2,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field } from "@/components/onboarding/field";

type ExamType =
  | "annual"
  | "term_with_final"
  | "term_weighted"
  | "semester"
  | "continuous";

const TYPE_OPTIONS: { value: ExamType; label: string; hint: string }[] = [
  {
    value: "annual",
    label: "Annual single",
    hint: "One exam = the whole year.",
  },
  {
    value: "term_with_final",
    label: "Term + final",
    hint: "Terms contribute weighted to the final.",
  },
  {
    value: "term_weighted",
    label: "Term weighted average",
    hint: "Final = weighted average of terms.",
  },
  {
    value: "semester",
    label: "Semester (Cambridge)",
    hint: "Two semesters, each scored.",
  },
  {
    value: "continuous",
    label: "Continuous assessment",
    hint: "Ongoing, no big-bang exam.",
  },
];

type SubjectConfig = {
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  maxMarks: number;
  passingMarks: number;
  weightInTotal: number;
  examDate: string;
};

type ClassConfig = {
  classId: string;
  className: string;
  subjects: SubjectConfig[];
};

export function ExamCreateWizard({
  branchId,
  open,
  onOpenChange,
}: {
  branchId: string;
  open: boolean;
  onOpenChange: (next: boolean) => void;
}) {
  const utils = trpc.useUtils();
  const create = trpc.exam.create.useMutation();
  const classListQuery = trpc.class.listForBranch.useQuery(
    { branchId },
    { enabled: open },
  );
  const termListQuery = trpc.academicTerm.list.useQuery(
    { branchId },
    { enabled: open },
  );

  const [step, setStep] = React.useState<1 | 2 | 3 | 4>(1);
  // Step 1
  const [name, setName] = React.useState("");
  const [examType, setExamType] = React.useState<ExamType>("annual");
  const [termNumber, setTermNumber] = React.useState<number | null>(null);
  const [academicTermId, setAcademicTermId] = React.useState<string>("");
  const [weight, setWeight] = React.useState<number | null>(null);
  const [startDate, setStartDate] = React.useState("");
  const [endDate, setEndDate] = React.useState("");
  const [resultPublishDate, setResultPublishDate] = React.useState("");

  // Default to the latest active term once the list lands.
  React.useEffect(() => {
    if (!termListQuery.data || academicTermId) return;
    const active = termListQuery.data.filter((t) => t.isActive);
    const pick = active[active.length - 1] ?? termListQuery.data[termListQuery.data.length - 1];
    if (pick) setAcademicTermId(pick.id);
  }, [termListQuery.data, academicTermId]);

  // Step 2
  const [pickedClassIds, setPickedClassIds] = React.useState<string[]>([]);

  // Step 3
  const [classConfigs, setClassConfigs] = React.useState<ClassConfig[]>([]);

  const classSubjectsQuery = trpc.subject.listForClasses.useQuery(
    { classIds: pickedClassIds },
    { enabled: open && step >= 3 && pickedClassIds.length > 0 },
  );

  React.useEffect(() => {
    if (!open) {
      // Reset on close.
      setStep(1);
      setName("");
      setExamType("annual");
      setTermNumber(null);
      setWeight(null);
      setStartDate("");
      setEndDate("");
      setResultPublishDate("");
      setAcademicTermId("");
      setPickedClassIds([]);
      setClassConfigs([]);
    }
  }, [open]);

  // Hydrate step-3 configs once the per-class subject mappings land.
  React.useEffect(() => {
    if (!classSubjectsQuery.data || pickedClassIds.length === 0) return;
    const classRows = classListQuery.data ?? [];
    const byClassName = new Map(classRows.map((c) => [c.id, c.name]));
    const grouped = new Map<string, SubjectConfig[]>();
    for (const row of classSubjectsQuery.data) {
      const list = grouped.get(row.assignment.classId) ?? [];
      list.push({
        subjectId: row.subject.id,
        subjectName: row.subject.name,
        subjectCode: row.subject.code,
        maxMarks: row.assignment.maxMarks,
        passingMarks: row.assignment.passingMarks,
        weightInTotal: 100,
        examDate: "",
      });
      grouped.set(row.assignment.classId, list);
    }
    const configs: ClassConfig[] = pickedClassIds.map((id) => ({
      classId: id,
      className: byClassName.get(id) ?? "Class",
      subjects: grouped.get(id) ?? [],
    }));
    setClassConfigs(configs);
  }, [classSubjectsQuery.data, pickedClassIds, classListQuery.data]);

  function toggleClass(id: string) {
    setPickedClassIds((cur) =>
      cur.includes(id) ? cur.filter((v) => v !== id) : [...cur, id],
    );
  }

  function updateSubjectField(
    classIdx: number,
    subjectIdx: number,
    field: keyof SubjectConfig,
    value: number | string,
  ) {
    setClassConfigs((cur) => {
      const next = cur.map((c) => ({ ...c, subjects: c.subjects.slice() }));
      const target = next[classIdx]?.subjects[subjectIdx];
      if (!target) return cur;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (target as any)[field] = value;
      return next;
    });
  }

  function applyToAllClasses(sourceClassIdx: number) {
    setClassConfigs((cur) => {
      const source = cur[sourceClassIdx];
      if (!source) return cur;
      // For each subject in source by code, mirror max/passing/weight
      // into the same-coded subject in every other class.
      return cur.map((c, i) => {
        if (i === sourceClassIdx) return c;
        return {
          ...c,
          subjects: c.subjects.map((s) => {
            const matching = source.subjects.find(
              (ss) => ss.subjectCode === s.subjectCode,
            );
            if (!matching) return s;
            return {
              ...s,
              maxMarks: matching.maxMarks,
              passingMarks: matching.passingMarks,
              weightInTotal: matching.weightInTotal,
            };
          }),
        };
      });
    });
    toast.success("Applied to all classes.");
  }

  function canProceedFromStep1(): boolean {
    return name.trim().length >= 1 && !!examType && !!academicTermId;
  }
  function canProceedFromStep2(): boolean {
    return pickedClassIds.length > 0;
  }
  function canProceedFromStep3(): boolean {
    return (
      classConfigs.length > 0 &&
      classConfigs.every((c) => c.subjects.length > 0)
    );
  }

  async function onSubmit() {
    try {
      const payload = {
        branchId,
        academicTermId: academicTermId || null,
        name: name.trim(),
        examType,
        termNumber: termNumber,
        weightPercentage: weight,
        startDate: startDate ? new Date(startDate) : null,
        endDate: endDate ? new Date(endDate) : null,
        resultPublishDate: resultPublishDate
          ? new Date(resultPublishDate)
          : null,
        classes: classConfigs.map((c) => ({
          classId: c.classId,
          subjects: c.subjects.map((s) => ({
            subjectId: s.subjectId,
            maxMarks: s.maxMarks,
            passingMarks: s.passingMarks,
            weightInTotal: s.weightInTotal,
            examDate: s.examDate ? new Date(s.examDate) : null,
          })),
        })),
      };
      const created = await create.mutateAsync(payload);
      toast.success(`Exam "${created.name}" created.`);
      await utils.exam.list.invalidate();
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not create exam.");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>New exam</DialogTitle>
          <DialogDescription>
            {step === 1 && "Step 1 of 4 · Basic info"}
            {step === 2 && "Step 2 of 4 · Pick classes"}
            {step === 3 && "Step 3 of 4 · Configure subjects per class"}
            {step === 4 && "Step 4 of 4 · Review & create"}
          </DialogDescription>
        </DialogHeader>

        <ProgressBar step={step} />

        {step === 1 && (
          <div className="grid gap-4">
            <Field label="Name">
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="First Term Exam 2026"
              />
            </Field>
            <Field
              label="Academic Term"
              hint="Pulls test rollup marks from this term"
            >
              {termListQuery.isLoading ? (
                <p className="text-xs text-muted-foreground">Loading terms…</p>
              ) : !termListQuery.data ||
                termListQuery.data.length === 0 ? (
                <p className="rounded border border-dashed border-warning-fg/40 bg-warning-bg/30 px-2 py-1.5 text-xs text-warning-fg">
                  No academic terms configured. Add them from Branch settings →
                  Academic Terms.
                </p>
              ) : (
                <select
                  value={academicTermId}
                  onChange={(e) => setAcademicTermId(e.target.value)}
                  className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm"
                >
                  {termListQuery.data.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                      {!t.isActive ? " (inactive)" : ""}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="Type">
              <div className="grid gap-2 sm:grid-cols-2">
                {TYPE_OPTIONS.map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => setExamType(t.value)}
                    className={cn(
                      "rounded-lg border px-3 py-2 text-left text-xs transition",
                      examType === t.value
                        ? "border-primary-600 bg-primary-50 text-primary-700"
                        : "border-border-soft bg-card hover:border-primary-300",
                    )}
                  >
                    <div className="font-semibold">{t.label}</div>
                    <div className="mt-0.5 text-[11px] text-muted-foreground">
                      {t.hint}
                    </div>
                  </button>
                ))}
              </div>
            </Field>
            {(examType === "term_with_final" ||
              examType === "term_weighted") && (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Term number">
                  <Input
                    type="number"
                    min={1}
                    max={6}
                    value={termNumber ?? ""}
                    onChange={(e) =>
                      setTermNumber(
                        e.target.value === ""
                          ? null
                          : Number(e.target.value),
                      )
                    }
                  />
                </Field>
                <Field
                  label="Weight in final %"
                  hint="Contribution of this term"
                >
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    value={weight ?? ""}
                    onChange={(e) =>
                      setWeight(
                        e.target.value === ""
                          ? null
                          : Number(e.target.value),
                      )
                    }
                  />
                </Field>
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Start date">
                <Input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </Field>
              <Field label="End date">
                <Input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </Field>
              <Field label="Result publish date">
                <Input
                  type="date"
                  value={resultPublishDate}
                  onChange={(e) => setResultPublishDate(e.target.value)}
                />
              </Field>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="grid gap-3">
            <p className="text-sm text-muted-foreground">
              Pick which classes are taking this exam.
            </p>
            {classListQuery.isLoading ? (
              <p className="text-sm text-muted-foreground">Loading classes…</p>
            ) : !classListQuery.data || classListQuery.data.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border-soft bg-card p-6 text-center text-sm text-muted-foreground">
                No classes set up yet. Add classes from Branch settings first.
              </p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {classListQuery.data.map((c) => {
                  const checked = pickedClassIds.includes(c.id);
                  return (
                    <label
                      key={c.id}
                      className={cn(
                        "flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition",
                        checked
                          ? "border-primary-600 bg-primary-50 text-primary-700"
                          : "border-border-soft bg-card hover:border-primary-300",
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleClass(c.id)}
                        className="size-4 accent-primary-600"
                      />
                      <span className="font-medium">{c.name}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {step === 3 && (
          <div className="grid gap-4">
            <p className="text-sm text-muted-foreground">
              Configure max/passing marks per subject. Defaults come from each
              class's subject mapping.
            </p>
            {classSubjectsQuery.isLoading ? (
              <p className="text-sm text-muted-foreground">
                Loading subjects…
              </p>
            ) : (
              classConfigs.map((c, classIdx) => (
                <div
                  key={c.classId}
                  className="rounded-lg border border-border-soft bg-card p-3"
                >
                  <header className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-foreground">
                      {c.className}
                    </h3>
                    {classConfigs.length > 1 && c.subjects.length > 0 && (
                      <button
                        type="button"
                        onClick={() => applyToAllClasses(classIdx)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-primary-700 hover:underline"
                      >
                        <Wand2 className="size-3" /> Apply to all classes
                      </button>
                    )}
                  </header>
                  {c.subjects.length === 0 ? (
                    <p className="mt-2 rounded bg-warning-bg/40 px-3 py-2 text-xs text-warning-fg">
                      This class has no subjects mapped. Assign subjects from
                      the Subjects tab first.
                    </p>
                  ) : (
                    <div className="mt-2 overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                          <tr>
                            <th className="py-1 text-left font-semibold">
                              Subject
                            </th>
                            <th className="py-1 text-right font-semibold">
                              Max
                            </th>
                            <th className="py-1 text-right font-semibold">
                              Passing
                            </th>
                            <th className="py-1 text-right font-semibold">
                              Weight %
                            </th>
                            <th className="py-1 text-left font-semibold">
                              Date
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {c.subjects.map((s, subjectIdx) => (
                            <tr
                              key={s.subjectId}
                              className="border-t border-border-soft"
                            >
                              <td className="py-1.5 font-medium text-foreground">
                                {s.subjectName}
                                <span className="ml-1 text-[10px] text-tertiary-foreground">
                                  {s.subjectCode}
                                </span>
                              </td>
                              <td className="py-1.5 pl-2 text-right">
                                <input
                                  type="number"
                                  className="h-7 w-16 rounded border border-input bg-card px-2 text-right text-xs"
                                  value={s.maxMarks}
                                  onChange={(e) =>
                                    updateSubjectField(
                                      classIdx,
                                      subjectIdx,
                                      "maxMarks",
                                      Number(e.target.value),
                                    )
                                  }
                                />
                              </td>
                              <td className="py-1.5 pl-2 text-right">
                                <input
                                  type="number"
                                  className="h-7 w-16 rounded border border-input bg-card px-2 text-right text-xs"
                                  value={s.passingMarks}
                                  onChange={(e) =>
                                    updateSubjectField(
                                      classIdx,
                                      subjectIdx,
                                      "passingMarks",
                                      Number(e.target.value),
                                    )
                                  }
                                />
                              </td>
                              <td className="py-1.5 pl-2 text-right">
                                <input
                                  type="number"
                                  className="h-7 w-16 rounded border border-input bg-card px-2 text-right text-xs"
                                  value={s.weightInTotal}
                                  onChange={(e) =>
                                    updateSubjectField(
                                      classIdx,
                                      subjectIdx,
                                      "weightInTotal",
                                      Number(e.target.value),
                                    )
                                  }
                                />
                              </td>
                              <td className="py-1.5 pl-2">
                                <input
                                  type="date"
                                  className="h-7 rounded border border-input bg-card px-2 text-xs"
                                  value={s.examDate}
                                  onChange={(e) =>
                                    updateSubjectField(
                                      classIdx,
                                      subjectIdx,
                                      "examDate",
                                      e.target.value,
                                    )
                                  }
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {step === 4 && (
          <div className="grid gap-3 text-sm">
            <ReviewRow label="Name" value={name} />
            <ReviewRow
              label="Academic Term"
              value={
                termListQuery.data?.find((t) => t.id === academicTermId)?.name ??
                "—"
              }
            />
            <ReviewRow
              label="Type"
              value={
                TYPE_OPTIONS.find((t) => t.value === examType)?.label ?? examType
              }
            />
            {(examType === "term_with_final" ||
              examType === "term_weighted") && (
              <>
                <ReviewRow
                  label="Term"
                  value={termNumber !== null ? `${termNumber}` : "—"}
                />
                <ReviewRow
                  label="Weight"
                  value={weight !== null ? `${weight}%` : "—"}
                />
              </>
            )}
            <ReviewRow label="Dates" value={`${startDate || "—"} → ${endDate || "—"}`} />
            <ReviewRow label="Result publish" value={resultPublishDate || "—"} />
            <ReviewRow
              label="Classes"
              value={`${classConfigs.length} class${classConfigs.length === 1 ? "" : "es"}`}
            />
            <ReviewRow
              label="Subjects total"
              value={`${classConfigs.reduce((acc, c) => acc + c.subjects.length, 0)}`}
            />
          </div>
        )}

        <div className="-mx-5 -mb-5 flex items-center justify-between border-t border-border-soft px-5 py-3">
          <Button
            variant="ghost"
            onClick={() => (step === 1 ? onOpenChange(false) : setStep((step - 1) as 1 | 2 | 3))}
            disabled={create.isPending}
          >
            {step === 1 ? "Cancel" : (
              <>
                <ArrowLeft className="size-4" />
                Back
              </>
            )}
          </Button>
          {step < 4 ? (
            <Button
              variant="action"
              disabled={
                (step === 1 && !canProceedFromStep1()) ||
                (step === 2 && !canProceedFromStep2()) ||
                (step === 3 && !canProceedFromStep3())
              }
              onClick={() => setStep(((step + 1) as 1 | 2 | 3 | 4))}
            >
              Next
              <ArrowRight className="size-4" />
            </Button>
          ) : (
            <Button
              variant="action"
              onClick={onSubmit}
              disabled={create.isPending}
            >
              {create.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Plus className="size-4" />
              )}
              Create exam
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ProgressBar({ step }: { step: 1 | 2 | 3 | 4 }) {
  return (
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4].map((s) => (
        <div
          key={s}
          className={cn(
            "h-1 flex-1 rounded-full transition",
            s <= step ? "bg-primary-700" : "bg-background-subtle",
          )}
        />
      ))}
    </div>
  );
}

function ReviewRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between rounded-lg border border-border-soft bg-card px-3 py-2 text-sm">
      <span className="text-xs uppercase tracking-[0.12em] text-muted-foreground">
        {label}
      </span>
      <span className="font-medium text-foreground">{value}</span>
    </div>
  );
}
