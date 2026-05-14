// Pakistani-style result card layout. Portrait A4. Used by both the
// single-student print page and the bulk-print page (the bulk page
// renders many of these with page-break-after between them).
//
// Sections:
//   • Header: institution logo + name + branch + city
//   • Title strip: "RESULT CARD" / exam name / dates
//   • Student block: photo placeholder, name, GR, class, section,
//     roll number, father's name (from primary guardian)
//   • Subjects table: subject, max, obtained, %, grade
//   • Totals row + grand percentage + GPA + letter grade
//   • Position lines (in class / in section) and result-status pill
//   • Remarks (class teacher + principal) + signatures
//   • Footer: "Issued on …"
"use client";
import * as React from "react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";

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
};

const RESULT_STATUS_LABELS: Record<string, string> = {
  pass: "PASS",
  fail: "FAIL",
  compartment: "COMPARTMENT",
  absent: "ABSENT",
};
const RESULT_STATUS_TINTS: Record<string, string> = {
  pass: "bg-success-bg text-success-fg",
  fail: "bg-danger-bg text-danger-fg",
  compartment: "bg-warning-bg text-warning-fg",
  absent: "bg-background-subtle text-muted-foreground",
};

function gradeFor(percentage: number, max: number, passing: number): string {
  if (max === 0) return "—";
  const pct = (percentage / max) * 100;
  if (pct < (passing / max) * 100) return "F";
  if (pct >= 90) return "A+";
  if (pct >= 80) return "A";
  if (pct >= 70) return "B+";
  if (pct >= 60) return "B";
  if (pct >= 50) return "C+";
  if (pct >= 40) return "C";
  return "D";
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
  } = data;

  // Show the rollup columns only when the feature is enabled at the
  // branch AND at least one subject has a non-zero test total. Legacy
  // exams without a term default to no rollup display.
  const showRollup = !!(
    testRollup?.enabled &&
    subjects.some((s) => (s.testRollup?.total ?? 0) > 0)
  );
  // Combined totals across all subjects, used for the totals row.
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
        <header className="flex items-center gap-4 border-b-2 border-foreground pb-3 print:border-black">
          {institution?.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={institution.logoUrl}
              alt={institution.name}
              className="h-16 w-16 rounded-full border border-border-soft object-cover"
            />
          ) : (
            <div className="grid h-16 w-16 place-items-center rounded-full border border-border-soft bg-background-subtle text-xl font-bold text-primary-700">
              {institution?.name?.[0] ?? "K"}
            </div>
          )}
          <div className="flex-1 text-center">
            <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              {institution?.name ?? "Institution"}
            </h1>
            <p className="mt-1 text-xs text-muted-foreground">
              {branch?.name}
              {branch?.address ? ` · ${branch.address}` : null}
              {institution?.city ? ` · ${institution.city}` : null}
            </p>
            {(branch?.phone || institution?.contactPhone) && (
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                ☎ {branch?.phone ?? institution?.contactPhone}
              </p>
            )}
          </div>
        </header>

        <section className="mt-4 text-center">
          <h2 className="text-lg font-bold tracking-[0.18em] text-primary-700">
            RESULT CARD
          </h2>
          <p className="mt-0.5 text-sm font-semibold text-foreground">
            {exam.name}
          </p>
          {exam.startDate && exam.endDate && (
            <p className="text-[11px] text-muted-foreground">
              {format(new Date(exam.startDate), "MMM d, yyyy")} —{" "}
              {format(new Date(exam.endDate), "MMM d, yyyy")}
            </p>
          )}
        </section>

        <section className="mt-4 grid grid-cols-[minmax(0,1fr)_96px] gap-4 border border-border-soft bg-background-subtle/40 p-3 text-sm print:bg-transparent">
          <div className="grid grid-cols-2 gap-x-4 gap-y-1">
            <KV label="Name" value={`${student.firstName} ${student.lastName}`} />
            <KV
              label="Father's name"
              value={
                guardian
                  ? `${guardian.firstName} ${guardian.lastName}`
                  : "—"
              }
            />
            <KV label="GR Number" value={student.grNumber} />
            <KV label="Roll Number" value={student.rollNumber !== null ? `${student.rollNumber}` : "—"} />
            <KV label="Class" value={klass?.name ?? "—"} />
            <KV label="Section" value={section?.name ?? "—"} />
          </div>
          {student.photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={student.photoUrl}
              alt=""
              className="h-24 w-24 self-start rounded border border-border-soft object-cover"
            />
          ) : (
            <div className="grid h-24 w-24 place-items-center self-start rounded border border-border-soft bg-background-subtle text-lg font-bold text-primary-700">
              {student.firstName[0]}
              {student.lastName[0]}
            </div>
          )}
        </section>

        <section className="mt-4">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-2 border-foreground bg-background-subtle text-[11px] uppercase tracking-[0.1em] print:border-black print:bg-transparent">
                <th className="border-r border-foreground px-2 py-1.5 text-left print:border-black">
                  #
                </th>
                <th className="border-r border-foreground px-2 py-1.5 text-left print:border-black">
                  Subject
                </th>
                <th className="border-r border-foreground px-2 py-1.5 text-right print:border-black">
                  Exam
                  <span className="block text-[9px] font-normal opacity-70">
                    obt / max
                  </span>
                </th>
                {showRollup && (
                  <th className="border-r border-foreground px-2 py-1.5 text-right print:border-black">
                    Tests
                    <span className="block text-[9px] font-normal opacity-70">
                      obt / max
                    </span>
                  </th>
                )}
                {showRollup && (
                  <th className="border-r border-foreground px-2 py-1.5 text-right print:border-black">
                    Total
                    <span className="block text-[9px] font-normal opacity-70">
                      obt / max
                    </span>
                  </th>
                )}
                <th className="border-r border-foreground px-2 py-1.5 text-right print:border-black">
                  %
                </th>
                <th className="px-2 py-1.5 text-right">Grade</th>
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
                const testObtained = showRollup ? s.testRollup?.obtained ?? 0 : 0;
                const testTotal = showRollup ? s.testRollup?.total ?? 0 : 0;
                const combinedSubjectObtained =
                  (value ?? 0) + testObtained;
                const combinedSubjectMax = max + testTotal;
                const pct =
                  combinedSubjectMax > 0 && value !== null
                    ? Math.round(
                        (combinedSubjectObtained / combinedSubjectMax) * 1000,
                      ) / 10
                    : value !== null
                      ? Math.round((value / max) * 1000) / 10
                      : null;
                const grade =
                  isAbsent
                    ? "—"
                    : value === null
                      ? "—"
                      : gradeFor(value, max, passing);
                const failed = value !== null && value < passing;
                return (
                  <tr
                    key={s.examSubject.id}
                    className={cn(
                      "border border-foreground print:border-black",
                      failed && "bg-danger-bg/40",
                    )}
                  >
                    <td className="border-r border-foreground px-2 py-1 tabular-nums print:border-black">
                      {idx + 1}
                    </td>
                    <td className="border-r border-foreground px-2 py-1 print:border-black">
                      {s.subject.name}
                    </td>
                    <td className="border-r border-foreground px-2 py-1 text-right tabular-nums print:border-black">
                      {isAbsent
                        ? "ABSENT"
                        : value !== null
                          ? `${value} / ${max}`
                          : `— / ${max}`}
                    </td>
                    {showRollup && (
                      <td className="border-r border-foreground px-2 py-1 text-right tabular-nums print:border-black">
                        {testTotal > 0
                          ? `${testObtained} / ${testTotal}`
                          : "—"}
                      </td>
                    )}
                    {showRollup && (
                      <td className="border-r border-foreground px-2 py-1 text-right tabular-nums font-semibold print:border-black">
                        {combinedSubjectMax > 0 && value !== null
                          ? `${combinedSubjectObtained} / ${combinedSubjectMax}`
                          : "—"}
                      </td>
                    )}
                    <td className="border-r border-foreground px-2 py-1 text-right tabular-nums print:border-black">
                      {pct !== null ? `${pct}%` : "—"}
                    </td>
                    <td className="px-2 py-1 text-right font-mono font-semibold tabular-nums">
                      {grade}
                    </td>
                  </tr>
                );
              })}
              {result && (
                <tr className="border-2 border-foreground bg-background-subtle font-semibold print:border-black print:bg-transparent">
                  <td
                    colSpan={2}
                    className="border-r border-foreground px-2 py-1.5 print:border-black"
                  >
                    Total
                  </td>
                  <td className="border-r border-foreground px-2 py-1.5 text-right tabular-nums print:border-black">
                    {Number(result.totalMarksObtained).toFixed(0)} /{" "}
                    {Number(result.totalMaxMarks).toFixed(0)}
                  </td>
                  {showRollup && (
                    <td className="border-r border-foreground px-2 py-1.5 text-right tabular-nums print:border-black">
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
                    <td className="border-r border-foreground px-2 py-1.5 text-right tabular-nums print:border-black">
                      {combinedObtained.toFixed(0)} / {combinedMax.toFixed(0)}
                    </td>
                  )}
                  <td className="border-r border-foreground px-2 py-1.5 text-right tabular-nums print:border-black">
                    {showRollup
                      ? `${combinedPct.toFixed(2)}%`
                      : `${Number(result.percentage).toFixed(2)}%`}
                  </td>
                  <td className="px-2 py-1.5 text-right font-mono font-bold tabular-nums">
                    {result.letterGrade ?? "—"}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>

        {result && (
          <section className="mt-4 grid grid-cols-3 gap-3 border border-border-soft p-3 text-xs print:border-black">
            <div>
              <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                Position in class
              </p>
              <p className="mt-0.5 text-base font-bold text-foreground">
                {result.positionInClass ?? "—"}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                Position in section
              </p>
              <p className="mt-0.5 text-base font-bold text-foreground">
                {result.positionInSection ?? "—"}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                Result
              </p>
              <p
                className={cn(
                  "mt-0.5 inline-flex items-center rounded px-2 py-0.5 text-xs font-bold tracking-[0.1em]",
                  RESULT_STATUS_TINTS[result.resultStatus],
                )}
              >
                {RESULT_STATUS_LABELS[result.resultStatus]}
              </p>
              {result.gpa !== null && (
                <p className="mt-0.5 text-[10px] text-muted-foreground">
                  GPA {Number(result.gpa).toFixed(2)}
                </p>
              )}
            </div>
          </section>
        )}

        <section className="mt-4 grid grid-cols-2 gap-4 text-xs">
          <div className="border-b border-foreground pb-6 print:border-black">
            <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
              Class teacher remarks
            </p>
            <p className="mt-1 italic text-foreground">
              {result?.classTeacherRemarks ?? " "}
            </p>
            <p className="mt-6 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
              Class teacher signature
            </p>
          </div>
          <div className="border-b border-foreground pb-6 print:border-black">
            <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
              Principal remarks
            </p>
            <p className="mt-1 italic text-foreground">
              {result?.principalRemarks ?? " "}
            </p>
            <p className="mt-6 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
              Principal signature
            </p>
          </div>
        </section>

        <footer className="mt-3 flex items-end justify-between gap-3 text-[10px] text-muted-foreground">
          <div>
            {testRollup?.termName && (
              <p>
                Term:{" "}
                <span className="font-medium text-foreground">
                  {testRollup.termName}
                </span>
              </p>
            )}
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

function KV({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
        {label}
      </p>
      <p className="text-sm font-medium text-foreground">{value}</p>
    </div>
  );
}
