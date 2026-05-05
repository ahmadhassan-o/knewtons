// Exam computation helpers. Centralised so the publish flow + the
// "preview your result" tool can reuse the same logic — there's no
// place that re-implements the percentage / grade math.
//
// Pakistani conventions baked in:
//   - 33% is the seeded passing default (overridable per exam_subject).
//   - "compartment" = passing overall but failing exactly one subject.
//     Two-or-more failed = "fail". The local IBCC convention varies by
//     board so we default to one-subject compartments and let admins
//     edit the result row's status manually if needed.
//   - "absent" beats every other status — if every subject row has
//     is_absent=true the student is reported as absent, no percentage.
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db as dbType } from "@/db";
import { exams, examSubjects, studentMarks, examResults } from "@/db/schema/exams";
import { gradeBands, academicYears } from "@/db/schema/academics";
import { students } from "@/db/schema/people";

type Database = typeof dbType;

export type ComputedResult = {
  totalMarksObtained: number;
  totalMaxMarks: number;
  percentage: number;
  subjectsFailed: number;
  resultStatus: "pass" | "fail" | "compartment" | "absent";
  letterGrade: string | null;
  gpa: number | null;
  gradeBandId: string | null;
};

export async function computeStudentResult(input: {
  examId: string;
  studentId: string;
  classId: string;
  db: Database;
}): Promise<ComputedResult> {
  const { examId, studentId, classId, db } = input;

  const examSubjectRows = await db
    .select()
    .from(examSubjects)
    .where(
      and(
        eq(examSubjects.examId, examId),
        eq(examSubjects.classId, classId),
      ),
    );
  if (examSubjectRows.length === 0) {
    return {
      totalMarksObtained: 0,
      totalMaxMarks: 0,
      percentage: 0,
      subjectsFailed: 0,
      resultStatus: "absent",
      letterGrade: null,
      gpa: null,
      gradeBandId: null,
    };
  }

  const examSubjectIds = examSubjectRows.map((r) => r.id);
  const marks = await db
    .select()
    .from(studentMarks)
    .where(
      and(
        eq(studentMarks.studentId, studentId),
        inArray(studentMarks.examSubjectId, examSubjectIds),
      ),
    );
  const markBySubject = new Map(marks.map((m) => [m.examSubjectId, m]));

  let totalMaxMarks = 0;
  let totalObtained = 0;
  let subjectsFailed = 0;
  let absentCount = 0;
  let presentCount = 0;

  for (const es of examSubjectRows) {
    const max = es.maxMarks;
    const passing = es.passingMarks;
    totalMaxMarks += max;
    const m = markBySubject.get(es.id);
    if (!m || (m.marksObtained === null && !m.isAbsent)) {
      // Not entered — count as 0 but don't double-flag as absent.
      // The student row counts as a failure for this subject.
      subjectsFailed += 1;
      continue;
    }
    if (m.isAbsent) {
      absentCount += 1;
      subjectsFailed += 1;
      continue;
    }
    presentCount += 1;
    const obtained = Number(m.marksObtained ?? 0);
    totalObtained += obtained;
    if (obtained < passing) subjectsFailed += 1;
  }

  // Whole-exam absent: every subject was absent.
  if (
    examSubjectRows.length > 0 &&
    absentCount === examSubjectRows.length &&
    presentCount === 0
  ) {
    return {
      totalMarksObtained: 0,
      totalMaxMarks,
      percentage: 0,
      subjectsFailed,
      resultStatus: "absent",
      letterGrade: null,
      gpa: null,
      gradeBandId: null,
    };
  }

  const percentage =
    totalMaxMarks > 0
      ? Math.round((totalObtained / totalMaxMarks) * 10000) / 100
      : 0;

  let resultStatus: ComputedResult["resultStatus"];
  if (subjectsFailed === 0) resultStatus = "pass";
  else if (subjectsFailed === 1) resultStatus = "compartment";
  else resultStatus = "fail";

  const grade = await applyGradingScaleForExam({
    examId,
    percentage,
    db,
  });

  return {
    totalMarksObtained: Number(totalObtained.toFixed(2)),
    totalMaxMarks,
    percentage,
    subjectsFailed,
    resultStatus,
    letterGrade: grade?.letter ?? null,
    gpa: grade?.gpa ?? null,
    gradeBandId: grade?.gradeBandId ?? null,
  };
}

export async function applyGradingScaleForExam(input: {
  examId: string;
  percentage: number;
  db: Database;
}): Promise<{ letter: string; gpa: number | null; gradeBandId: string } | null> {
  const { examId, percentage, db } = input;
  const [exam] = await db
    .select({ academicYearId: exams.academicYearId })
    .from(exams)
    .where(eq(exams.id, examId))
    .limit(1);
  if (!exam) return null;
  const [year] = await db
    .select({ scaleId: academicYears.defaultGradingScaleId })
    .from(academicYears)
    .where(eq(academicYears.id, exam.academicYearId))
    .limit(1);
  if (!year?.scaleId) return null;

  return applyGradingScale({ percentage, gradingScaleId: year.scaleId, db });
}

export async function applyGradingScale(input: {
  percentage: number;
  gradingScaleId: string;
  db: Database;
}): Promise<{ letter: string; gpa: number | null; gradeBandId: string } | null> {
  const { percentage, gradingScaleId, db } = input;
  const bands = await db
    .select()
    .from(gradeBands)
    .where(eq(gradeBands.gradingScaleId, gradingScaleId))
    .orderBy(asc(gradeBands.displayOrder), desc(gradeBands.minPct));

  for (const b of bands) {
    const min = Number(b.minPct);
    const max = Number(b.maxPct);
    if (percentage >= min && percentage <= max) {
      return {
        letter: b.grade,
        gpa: b.gp !== null ? Number(b.gp) : null,
        gradeBandId: b.id,
      };
    }
  }
  return null;
}

// Re-rank students within a class. Called after every publishResults()
// so the cached position columns are in sync. Ties use dense ranking
// (two students at the same total share the rank, next one is rank+1).
export async function computePositions(input: {
  examId: string;
  classId: string;
  db: Database;
}): Promise<void> {
  const { examId, classId, db } = input;
  const rows = await db
    .select({
      id: examResults.id,
      total: examResults.totalMarksObtained,
    })
    .from(examResults)
    .where(
      and(eq(examResults.examId, examId), eq(examResults.classId, classId)),
    );
  const sorted = [...rows].sort((a, b) => Number(b.total) - Number(a.total));
  let lastTotal: number | null = null;
  let lastRank = 0;
  let cursor = 0;
  for (const row of sorted) {
    cursor += 1;
    const total = Number(row.total);
    if (lastTotal === null || total < lastTotal) {
      lastRank = cursor;
      lastTotal = total;
    }
    await db
      .update(examResults)
      .set({ positionInClass: lastRank })
      .where(eq(examResults.id, row.id));
  }
}

export async function computeSectionPositions(input: {
  examId: string;
  sectionId: string;
  db: Database;
}): Promise<void> {
  const { examId, sectionId, db } = input;
  // Pick all results in this exam whose student currently sits in this
  // section. (Section may have been re-assigned after the exam — we
  // honour the *current* section since that's what shows on the report.)
  const rows = await db
    .select({
      id: examResults.id,
      total: examResults.totalMarksObtained,
    })
    .from(examResults)
    .innerJoin(students, eq(students.id, examResults.studentId))
    .where(
      and(
        eq(examResults.examId, examId),
        eq(students.currentSectionId, sectionId),
      ),
    );
  const sorted = [...rows].sort((a, b) => Number(b.total) - Number(a.total));
  let lastTotal: number | null = null;
  let lastRank = 0;
  let cursor = 0;
  for (const row of sorted) {
    cursor += 1;
    const total = Number(row.total);
    if (lastTotal === null || total < lastTotal) {
      lastRank = cursor;
      lastTotal = total;
    }
    await db
      .update(examResults)
      .set({ positionInSection: lastRank })
      .where(eq(examResults.id, row.id));
  }
}

// Reserved for the term-aggregation flow (term_with_final and
// term_weighted_average exam types). The caller passes the term exam
// IDs + their weights and we return the final aggregate per student.
// Implementation lands in Phase D stage 2 once the UI is in place.
export type AggregatorInput = {
  examType:
    | "annual"
    | "term_with_final"
    | "term_weighted"
    | "semester"
    | "continuous";
  examIds: string[];
  weights?: number[];
};

export function examTypeAggregator(
  _input: AggregatorInput,
): { ready: false; reason: string } {
  return {
    ready: false,
    reason: "Term aggregation arrives in a follow-up; single-exam compute is live.",
  };
}
