// Pakistani-style result card. ONE template, reused by both the single
// and the bulk print pages. A4 portrait, print-optimised, designed to
// read cleanly in black-and-white print AND on screen.
//
// CALCULATION CONTRACT — IMPORTANT
// All existing math is preserved verbatim from the previous version:
//   * combinedObtained / combinedMax / combinedPct
//   * showRollup gate (branch flag AND any subject has rollup > 0)
//   * absent / null / failed handling
//   * overall letterGrade comes from result.letterGrade (already
//     populated by publishResults() via applyGradingScaleForExam)
// The ONLY calculation change is Decision 1: per-subject grade now
// looks up the percentage in `gradeBands` (the institution's
// configured scale) instead of the local hardcoded gradeFor() table.
// This makes per-subject grades match the overall grade's scale. If
// no scale is configured (gradeBands empty), the per-subject Grade
// column shows "—" rather than an arbitrary letter.
//
// BRANDING — consumed via CSS variables. The (branch) shell already
// emits <BrandingTheme primary accent /> at the top of every page,
// which overrides --primary, --primary-500/600, --action, --ring,
// --accent on :root. Every brand class below (text-primary-700,
// bg-primary-50, etc.) picks tenant colors up automatically; the
// neutral fallback is the indigo ramp from globals.css when no
// override is set.
"use client";
import * as React from "react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";

export type GradeBand = {
  grade: string;
  minPct: string;
  maxPct: string;
  gp: string | null;
  isPass: boolean;
  displayOrder: number;
};

export type ResultCardData = {
  institution: {
    name: string;
    logoUrl: string | null;
    city: string | null;
    contactPhone: string | null;
  } | null;
  branch: {
    name: string;
    address: string | null;
    phone: string | null;
  } | null;
  testRollup?: {
    enabled: boolean;
    weightPercent: number;
    termName: string | null;
  };
  exam: {
    name: string;
    startDate: string | null;
    endDate: string | null;
    resultPublishDate: string | null;
  };
  student: {
    firstName: string;
    lastName: string;
    grNumber: string;
    rollNumber: number | null;
    photoUrl: string | null;
    dateOfBirth: string | null;
  };
  class: { name: string } | null;
  section: { name: string } | null;
  guardian: {
    firstName: string;
    lastName: string;
    relationship: string;
    phone: string;
  } | null;
  subjects: {
    examSubject: { id: string; maxMarks: number; passingMarks: number };
    subject: { name: string; code: string };
    mark:
      | {
          marksObtained: string | null;
          isAbsent: boolean;
          remarks: string | null;
        }
      | null;
    testRollup?: {
      obtained: number;
      total: number;
      isManualOverride: boolean;
    };
  }[];
  result: {
    totalMarksObtained: string;
    totalMaxMarks: string;
    percentage: string;
    gpa: string | null;
    letterGrade: string | null;
    positionInClass: number | null;
    positionInSection: number | null;
    resultStatus: "pass" | "fail" | "compartment" | "absent";
    classTeacherRemarks: string | null;
    principalRemarks: string | null;
  } | null;
  // Phase K additions — optional so older callers don't break, but in
  // practice both getResultCard and getResultCardsBatch supply them.
  branding?: {
    primary: string | null;
    accent: string | null;
    logoUrl: string | null;
  };
  gradeBands?: GradeBand[];
  attendance?: {
    present: number;
    total: number;
    percentage: number;
  } | null;
};

const RESULT_STATUS_LABELS: Record<string, string> = {
  pass: "PASS",
  fail: "FAIL",
  compartment: "COMPARTMENT",
  absent: "ABSENT",
};

const RESULT_STATUS_TINTS: Record<string, string> = {
  // High-contrast borders + bold text so each label is also legible
  // when printed B/W. Color is enhancement, not load-bearing.
  pass: "bg-success-bg text-success-fg ring-success",
  fail: "bg-danger-bg text-danger-fg ring-danger",
  compartment: "bg-warning-bg text-warning-fg ring-warning",
  absent: "bg-background-subtle text-muted-foreground ring-border-strong",
};

// Decision 1: per-subject grade lookup against the configured scale.
// Returns "—" when no scale is configured so we never show an
// arbitrary hardcoded letter that disagrees with the overall grade.
function gradeForPercentage(
  pct: number | null,
  bands: GradeBand[] | undefined,
): string {
  if (pct === null || !bands || bands.length === 0) return "—";
  for (const b of bands) {
    const min = Number(b.minPct);
    const max = Number(b.maxPct);
    if (pct >= min && pct <= max) return b.grade;
  }
  return "—";
}

export function ResultCard({ data }: { data: ResultCardData }) {
  const {
    institution,
    branch,
    exam,
    student,
    class: klass,
    section,
    guardian,
    subjects,
    result,
    testRollup,
    gradeBands,
    attendance,
  } = data;

  // Preserve the existing rollup-visibility gate verbatim.
  const showRollup = !!(
    testRollup?.enabled &&
    subjects.some((s) => (s.testRollup?.total ?? 0) > 0)
  );

  // Show the Remarks column only when at least one subject has a
  // remark — keeps the table from looking padded on schools that
  // don't use per-subject remarks.
  const showRemarks = subjects.some((s) => !!s.mark?.remarks?.trim());

  // Combined totals across all subjects — exact same math as before.
  const combinedObtained = subjects.reduce((acc, s) => {
    const value = s.mark?.isAbsent
      ? 0
      : s.mark?.marksObtained !== null && s.mark?.marksObtained !== undefined
        ? Number(s.mark.marksObtained)
        : 0;
    return acc + value + (showRollup ? s.testRollup?.obtained ?? 0 : 0);
  }, 0);
  const combinedMax = subjects.reduce(
    (acc, s) =>
      acc +
      s.examSubject.maxMarks +
      (showRollup ? s.testRollup?.total ?? 0 : 0),
    0,
  );
  const combinedPct =
    combinedMax > 0 ? (combinedObtained / combinedMax) * 100 : 0;

  return (
    <article className="result-card mx-auto w-[210mm] max-w-full bg-white text-foreground print:m-0 print:w-full print:p-0">
      <div className="border-2 border-foreground p-6 print:border-2 print:border-black print:p-4">
        {/* Header band — logo / school / report-card title */}
        <header className="grid grid-cols-[64px_minmax(0,1fr)_auto] items-center gap-4 border-b-[3px] border-primary-700 pb-3 print:border-black">
          {institution?.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={institution.logoUrl}
              alt={institution.name}
              className="h-16 w-16 rounded-full border border-border-strong bg-white object-cover"
            />
          ) : (
            <div className="grid h-16 w-16 place-items-center rounded-full border border-border-strong bg-primary-50 text-xl font-bold text-primary-700 print:bg-white">
              {institution?.name?.[0] ?? "K"}
            </div>
          )}
          <div className="text-center">
            <h1 className="text-2xl font-bold uppercase tracking-tight text-foreground">
              {institution?.name ?? "Institution"}
            </h1>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {[branch?.name, branch?.address, institution?.city]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {(branch?.phone || institution?.contactPhone) && (
              <p className="text-[11px] text-muted-foreground">
                ☎ {branch?.phone ?? institution?.contactPhone}
              </p>
            )}
          </div>
          <div className="text-right">
            <div className="inline-block rounded-sm border-2 border-primary-700 px-3 py-1 print:border-black">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-primary-700 print:text-black">
                Report Card
              </p>
              {testRollup?.termName && (
                <p className="mt-0.5 text-xs font-bold text-foreground">
                  {testRollup.termName}
                </p>
              )}
            </div>
          </div>
        </header>

        {/* Exam title strip */}
        <section className="mt-3 text-center">
          <p className="text-sm font-semibold tracking-wide text-foreground">
            {exam.name}
          </p>
          {exam.startDate && exam.endDate && (
            <p className="text-[11px] text-muted-foreground">
              {format(new Date(exam.startDate), "MMM d, yyyy")} —{" "}
              {format(new Date(exam.endDate), "MMM d, yyyy")}
            </p>
          )}
        </section>

        {/* Student strip — photo + bio */}
        <section className="mt-4 grid grid-cols-[minmax(0,1fr)_104px] gap-4 border-2 border-foreground bg-primary-50/40 p-3 text-sm print:border-black print:bg-transparent">
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
            <KV
              label="Name"
              value={`${student.firstName} ${student.lastName}`}
              strong
            />
            <KV
              label="Father / guardian"
              value={
                guardian
                  ? `${guardian.firstName} ${guardian.lastName}`
                  : "—"
              }
            />
            <KV label="GR Number" value={student.grNumber} />
            <KV
              label="Roll Number"
              value={
                student.rollNumber !== null ? `${student.rollNumber}` : "—"
              }
            />
            <KV label="Class" value={klass?.name ?? "—"} />
            <KV label="Section" value={section?.name ?? "—"} />
            {student.dateOfBirth && (
              <KV
                label="Date of birth"
                value={format(new Date(student.dateOfBirth), "MMM d, yyyy")}
              />
            )}
          </div>
          {student.photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={student.photoUrl}
              alt=""
              className="h-28 w-24 self-start rounded-sm border-2 border-foreground object-cover print:border-black"
            />
          ) : (
            <div className="grid h-28 w-24 place-items-center self-start rounded-sm border-2 border-dashed border-border-strong bg-background-subtle text-[10px] uppercase tracking-wider text-muted-foreground print:border-black">
              Photo
            </div>
          )}
        </section>

        {/* Subjects table */}
        <section className="mt-4">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-2 border-foreground bg-primary-50 text-[10px] uppercase tracking-[0.08em] print:border-black print:bg-transparent">
                <th className="border-r border-foreground px-2 py-2 text-left font-semibold print:border-black">
                  #
                </th>
                <th className="border-r border-foreground px-2 py-2 text-left font-semibold print:border-black">
                  Subject
                </th>
                <th className="border-r border-foreground px-2 py-2 text-right font-semibold print:border-black">
                  Exam
                  <span className="block text-[9px] font-normal opacity-70">
                    obt / max
                  </span>
                </th>
                {showRollup && (
                  <th className="border-r border-foreground px-2 py-2 text-right font-semibold print:border-black">
                    Tests
                    <span className="block text-[9px] font-normal opacity-70">
                      obt / max
                    </span>
                  </th>
                )}
                {showRollup && (
                  <th className="border-r border-foreground px-2 py-2 text-right font-semibold print:border-black">
                    Total
                    <span className="block text-[9px] font-normal opacity-70">
                      obt / max
                    </span>
                  </th>
                )}
                <th className="border-r border-foreground px-2 py-2 text-right font-semibold print:border-black">
                  %
                </th>
                <th
                  className={cn(
                    "px-2 py-2 text-right font-semibold",
                    showRemarks && "border-r border-foreground print:border-black",
                  )}
                >
                  Grade
                </th>
                {showRemarks && (
                  <th className="px-2 py-2 text-left font-semibold">
                    Remarks
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {subjects.map((s, idx) => {
                const max = s.examSubject.maxMarks;
                const passing = s.examSubject.passingMarks;
                const isAbsent = !!s.mark?.isAbsent;
                const value = isAbsent
                  ? null
                  : s.mark?.marksObtained !== null &&
                      s.mark?.marksObtained !== undefined
                    ? Number(s.mark.marksObtained)
                    : null;
                const testObtained = showRollup
                  ? s.testRollup?.obtained ?? 0
                  : 0;
                const testTotal = showRollup
                  ? s.testRollup?.total ?? 0
                  : 0;
                const combinedSubjectObtained = (value ?? 0) + testObtained;
                const combinedSubjectMax = max + testTotal;
                const pct =
                  combinedSubjectMax > 0 && value !== null
                    ? Math.round(
                        (combinedSubjectObtained / combinedSubjectMax) * 1000,
                      ) / 10
                    : value !== null
                      ? Math.round((value / max) * 1000) / 10
                      : null;
                // Decision 1: per-subject grade from configured scale.
                // Failed-by-passing-mark short-circuits to "F" so the
                // grade column matches the row tint.
                const failed = value !== null && value < passing;
                const grade = isAbsent
                  ? "—"
                  : value === null
                    ? "—"
                    : failed
                      ? "F"
                      : gradeForPercentage(pct, gradeBands);
                return (
                  <tr
                    key={s.examSubject.id}
                    className={cn(
                      "border border-foreground print:border-black",
                      failed && "bg-danger-bg/40",
                    )}
                  >
                    <td className="border-r border-foreground px-2 py-1.5 tabular-nums print:border-black">
                      {idx + 1}
                    </td>
                    <td className="border-r border-foreground px-2 py-1.5 font-medium print:border-black">
                      {s.subject.name}
                    </td>
                    <td className="border-r border-foreground px-2 py-1.5 text-right tabular-nums print:border-black">
                      {isAbsent
                        ? "ABSENT"
                        : value !== null
                          ? `${value} / ${max}`
                          : `— / ${max}`}
                    </td>
                    {showRollup && (
                      <td className="border-r border-foreground px-2 py-1.5 text-right tabular-nums print:border-black">
                        {testTotal > 0
                          ? `${testObtained} / ${testTotal}`
                          : "—"}
                      </td>
                    )}
                    {showRollup && (
                      <td className="border-r border-foreground px-2 py-1.5 text-right tabular-nums font-semibold print:border-black">
                        {combinedSubjectMax > 0 && value !== null
                          ? `${combinedSubjectObtained} / ${combinedSubjectMax}`
                          : "—"}
                      </td>
                    )}
                    <td className="border-r border-foreground px-2 py-1.5 text-right tabular-nums print:border-black">
                      {pct !== null ? `${pct}%` : "—"}
                    </td>
                    <td
                      className={cn(
                        "px-2 py-1.5 text-right font-mono font-semibold tabular-nums",
                        showRemarks &&
                          "border-r border-foreground print:border-black",
                      )}
                    >
                      {grade}
                    </td>
                    {showRemarks && (
                      <td className="px-2 py-1.5 text-left text-[11px] italic text-muted-foreground">
                        {s.mark?.remarks ?? ""}
                      </td>
                    )}
                  </tr>
                );
              })}
              {result && (
                <tr className="border-2 border-foreground bg-primary-100 font-bold print:border-black print:bg-transparent">
                  <td
                    colSpan={2}
                    className="border-r border-foreground px-2 py-2 print:border-black"
                  >
                    Total
                  </td>
                  <td className="border-r border-foreground px-2 py-2 text-right tabular-nums print:border-black">
                    {Number(result.totalMarksObtained).toFixed(0)} /{" "}
                    {Number(result.totalMaxMarks).toFixed(0)}
                  </td>
                  {showRollup && (
                    <td className="border-r border-foreground px-2 py-2 text-right tabular-nums print:border-black">
                      {subjects
                        .reduce(
                          (acc, s) => acc + (s.testRollup?.obtained ?? 0),
                          0,
                        )
                        .toFixed(0)}{" "}
                      /{" "}
                      {subjects
                        .reduce((acc, s) => acc + (s.testRollup?.total ?? 0), 0)
                        .toFixed(0)}
                    </td>
                  )}
                  {showRollup && (
                    <td className="border-r border-foreground px-2 py-2 text-right tabular-nums print:border-black">
                      {combinedObtained.toFixed(0)} / {combinedMax.toFixed(0)}
                    </td>
                  )}
                  <td className="border-r border-foreground px-2 py-2 text-right tabular-nums print:border-black">
                    {showRollup
                      ? `${combinedPct.toFixed(2)}%`
                      : `${Number(result.percentage).toFixed(2)}%`}
                  </td>
                  <td
                    className={cn(
                      "px-2 py-2 text-right font-mono font-bold tabular-nums",
                      showRemarks &&
                        "border-r border-foreground print:border-black",
                    )}
                  >
                    {result.letterGrade ?? "—"}
                  </td>
                  {showRemarks && <td />}
                </tr>
              )}
            </tbody>
          </table>
        </section>

        {/* Summary block — totals, grade, position, status */}
        {result && (
          <section className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <SummaryBox
              label="Total"
              value={`${Number(result.totalMarksObtained).toFixed(0)} / ${Number(
                result.totalMaxMarks,
              ).toFixed(0)}`}
            />
            <SummaryBox
              label="Percentage"
              value={`${Number(result.percentage).toFixed(2)}%`}
            />
            <SummaryBox
              label="Overall grade"
              value={result.letterGrade ?? "—"}
              hint={result.gpa !== null ? `GPA ${Number(result.gpa).toFixed(2)}` : undefined}
            />
            <SummaryBox
              label="Position in class"
              value={
                result.positionInClass !== null
                  ? `${result.positionInClass}`
                  : "—"
              }
              hint={
                result.positionInSection !== null
                  ? `Section: ${result.positionInSection}`
                  : undefined
              }
            />
          </section>
        )}

        {result && (
          <section className="mt-3 flex flex-wrap items-center justify-between gap-3 border-2 border-foreground bg-background-subtle/30 px-3 py-2 print:border-black print:bg-transparent">
            <div>
              <p className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                Result
              </p>
              <p
                className={cn(
                  "mt-0.5 inline-flex items-center rounded-sm px-3 py-0.5 text-sm font-bold tracking-[0.14em] ring-2 ring-inset",
                  RESULT_STATUS_TINTS[result.resultStatus],
                )}
              >
                {RESULT_STATUS_LABELS[result.resultStatus]}
              </p>
            </div>
            {attendance && (
              <div className="text-right">
                <p className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                  Attendance (session to date)
                </p>
                <p className="text-sm font-semibold text-foreground tabular-nums">
                  {attendance.percentage.toFixed(1)}%{" "}
                  <span className="font-normal text-muted-foreground">
                    (present {attendance.present} / {attendance.total})
                  </span>
                </p>
              </div>
            )}
          </section>
        )}

        {/* Grading legend — only when bands exist */}
        {gradeBands && gradeBands.length > 0 && (
          <section className="mt-3 border border-border-strong px-3 py-2 print:border-black">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Grading scale
            </p>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-foreground">
              {gradeBands.map((b) => (
                <span key={b.grade} className="tabular-nums">
                  <b className="font-mono font-semibold">{b.grade}</b>{" "}
                  <span className="text-muted-foreground">
                    {Number(b.minPct).toFixed(0)}–{Number(b.maxPct).toFixed(0)}%
                    {b.gp !== null && (
                      <> · GP {Number(b.gp).toFixed(2)}</>
                    )}
                  </span>
                </span>
              ))}
            </div>
          </section>
        )}

        {/* Remarks block — class teacher + principal */}
        <section className="mt-3 grid grid-cols-2 gap-4 text-xs">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Class teacher remarks
            </p>
            <p className="mt-1 min-h-[2.5rem] italic text-foreground">
              {result?.classTeacherRemarks?.trim() || " "}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Principal remarks
            </p>
            <p className="mt-1 min-h-[2.5rem] italic text-foreground">
              {result?.principalRemarks?.trim() || " "}
            </p>
          </div>
        </section>

        {/* Signature lines */}
        <section className="mt-4 grid grid-cols-3 gap-6 text-xs">
          <SignatureLine label="Class teacher" />
          <SignatureLine label="Principal" />
          <SignatureLine label="Parent / guardian" />
        </section>

        {/* Footer */}
        <footer className="mt-3 flex items-end justify-between gap-3 border-t border-border-soft pt-2 text-[10px] text-muted-foreground print:border-t-black">
          <div>
            {showRollup && testRollup && (
              <p>
                Exam: {100 - testRollup.weightPercent}% · Tests:{" "}
                {testRollup.weightPercent}%
              </p>
            )}
          </div>
          <p>
            Issued on{" "}
            {exam.resultPublishDate
              ? format(new Date(exam.resultPublishDate), "MMM d, yyyy")
              : format(new Date(), "MMM d, yyyy")}
          </p>
        </footer>
      </div>
    </article>
  );
}

function KV({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div>
      <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
        {label}
      </p>
      <p
        className={cn(
          "text-sm text-foreground",
          strong ? "font-semibold" : "font-medium",
        )}
      >
        {value}
      </p>
    </div>
  );
}

function SummaryBox({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="border-2 border-foreground p-2 print:border-black">
      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
        {label}
      </p>
      <p className="mt-0.5 text-base font-bold tabular-nums text-foreground">
        {value}
      </p>
      {hint && (
        <p className="text-[10px] text-muted-foreground">{hint}</p>
      )}
    </div>
  );
}

function SignatureLine({ label }: { label: string }) {
  return (
    <div>
      <div className="mt-6 h-px border-t border-foreground print:border-black" />
      <p className="mt-1 text-center text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
        {label}
      </p>
    </div>
  );
}
