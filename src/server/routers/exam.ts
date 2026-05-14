// Exam router. Owns lifecycle (planned → marks_entry → published →
// archived) plus the publish flow that materialises exam_results rows
// and re-ranks positions. The publish path is the only place result
// rows are created/updated; everything else reads them.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { router, tenantProcedure } from "../trpc";
import { branches } from "@/db/schema/branches";
import { classes } from "@/db/schema/classes";
import { academicYears } from "@/db/schema/academics";
import { academicTerms } from "@/db/schema/academic-terms";
import { students } from "@/db/schema/people";
import {
  exams,
  examSubjects,
  examResults,
  examTestRollupMarks,
  studentMarks,
  subjects,
} from "@/db/schema/exams";
import {
  classTests,
  classTestSubjects,
  classTestResults,
} from "@/db/schema/class-tests";
import { requirePermission, type Role } from "@/lib/permissions";
import {
  computeStudentResult,
  computePositions,
  computeSectionPositions,
} from "@/lib/exam-helpers";
import { logAction } from "@/lib/audit";
import { fireResultPublishedAlerts } from "@/lib/result-published-trigger";

const examTypeSchema = z.enum([
  "annual",
  "term_with_final",
  "term_weighted",
  "semester",
  "continuous",
]);

async function getExamInTenant(
  database: typeof import("@/db").db,
  institutionId: string,
  examId: string,
) {
  const [row] = await database
    .select({ exam: exams, branch: branches })
    .from(exams)
    .innerJoin(branches, eq(branches.id, exams.branchId))
    .where(
      and(
        eq(exams.id, examId),
        eq(branches.institutionId, institutionId),
      ),
    )
    .limit(1);
  return row ?? null;
}

async function ensureBranchInTenant(
  database: typeof import("@/db").db,
  institutionId: string,
  branchId: string,
): Promise<void> {
  const [row] = await database
    .select({ id: branches.id })
    .from(branches)
    .where(
      and(eq(branches.id, branchId), eq(branches.institutionId, institutionId)),
    )
    .limit(1);
  if (!row)
    throw new TRPCError({ code: "NOT_FOUND", message: "Branch not found." });
}

async function resolveActiveYearId(
  database: typeof import("@/db").db,
  institutionId: string,
): Promise<string> {
  const [row] = await database
    .select({ id: academicYears.id })
    .from(academicYears)
    .where(
      and(
        eq(academicYears.institutionId, institutionId),
        eq(academicYears.isActive, true),
      ),
    )
    .orderBy(desc(academicYears.createdAt))
    .limit(1);
  if (!row)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "No active academic year configured.",
    });
  return row.id;
}

export const examRouter = router({
  list: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        academicYearId: z.string().min(1).optional(),
        statuses: z
          .array(
            z.enum([
              "planned",
              "in_progress",
              "marks_entry",
              "published",
              "archived",
            ]),
          )
          .optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_exams");
      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      const conds = [eq(exams.branchId, input.branchId)];
      if (input.academicYearId)
        conds.push(eq(exams.academicYearId, input.academicYearId));
      if (input.statuses && input.statuses.length > 0)
        conds.push(inArray(exams.status, input.statuses));
      const examRows = await ctx.db
        .select()
        .from(exams)
        .where(and(...conds))
        .orderBy(desc(exams.createdAt));
      if (examRows.length === 0) return [];

      // Hydrate per-exam stats: classes, students, marks-entered % so the
      // active-tab cards can show progress without N round-trips.
      const examIds = examRows.map((e) => e.id);
      const subjectRows = await ctx.db
        .select({
          examId: examSubjects.examId,
          classId: examSubjects.classId,
          examSubjectId: examSubjects.id,
        })
        .from(examSubjects)
        .where(inArray(examSubjects.examId, examIds));

      const examIdToClasses = new Map<string, Set<string>>();
      const examIdToSubjects = new Map<string, string[]>();
      for (const r of subjectRows) {
        const cls = examIdToClasses.get(r.examId) ?? new Set<string>();
        cls.add(r.classId);
        examIdToClasses.set(r.examId, cls);
        const subs = examIdToSubjects.get(r.examId) ?? [];
        subs.push(r.examSubjectId);
        examIdToSubjects.set(r.examId, subs);
      }

      // Marks completion: count of student_marks with non-null + not absent
      // marks vs total slots (students × subjects per class).
      const allExamSubjectIds = subjectRows.map((r) => r.examSubjectId);
      const enteredCounts = allExamSubjectIds.length
        ? await ctx.db
            .select({
              examSubjectId: studentMarks.examSubjectId,
              entered: studentMarks.id,
            })
            .from(studentMarks)
            .where(
              and(
                inArray(studentMarks.examSubjectId, allExamSubjectIds),
                // Either has marks or marked absent.
              ),
            )
        : [];
      const enteredByExamSubject = new Map<string, number>();
      for (const r of enteredCounts) {
        enteredByExamSubject.set(
          r.examSubjectId,
          (enteredByExamSubject.get(r.examSubjectId) ?? 0) + 1,
        );
      }

      // Student count per class (for slot total).
      const allClassIds = Array.from(
        new Set(subjectRows.map((r) => r.classId)),
      );
      const studentCounts = allClassIds.length
        ? await ctx.db
            .select({
              classId: students.currentClassId,
              id: students.id,
            })
            .from(students)
            .where(
              and(
                inArray(students.currentClassId, allClassIds),
                eq(students.admissionStatus, "enrolled"),
                isNull(students.deletedAt),
              ),
            )
        : [];
      const studentsByClass = new Map<string, number>();
      for (const r of studentCounts) {
        if (!r.classId) continue;
        studentsByClass.set(
          r.classId,
          (studentsByClass.get(r.classId) ?? 0) + 1,
        );
      }

      return examRows.map((e) => {
        const classIds = Array.from(examIdToClasses.get(e.id) ?? []);
        const examSubjectIds = examIdToSubjects.get(e.id) ?? [];
        const slotsTotal = subjectRows
          .filter((r) => r.examId === e.id)
          .reduce(
            (acc, r) => acc + (studentsByClass.get(r.classId) ?? 0),
            0,
          );
        const entered = examSubjectIds.reduce(
          (acc, id) => acc + (enteredByExamSubject.get(id) ?? 0),
          0,
        );
        const totalStudents = classIds.reduce(
          (acc, id) => acc + (studentsByClass.get(id) ?? 0),
          0,
        );
        const pct =
          slotsTotal > 0 ? Math.round((entered / slotsTotal) * 100) : 0;
        return {
          ...e,
          classCount: classIds.length,
          studentCount: totalStudents,
          marksEnteredPct: pct,
        };
      });
    }),

  getById: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_exams");
      const found = await getExamInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      const examSubjectsRows = await ctx.db
        .select({
          examSubject: examSubjects,
          subject: subjects,
          class: classes,
        })
        .from(examSubjects)
        .innerJoin(subjects, eq(subjects.id, examSubjects.subjectId))
        .innerJoin(classes, eq(classes.id, examSubjects.classId))
        .where(eq(examSubjects.examId, found.exam.id))
        .orderBy(asc(classes.level), asc(classes.name), asc(examSubjects.displayOrder));

      return { exam: found.exam, examSubjects: examSubjectsRows };
    }),

  create: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        academicTermId: z.string().min(1).nullable().optional(),
        name: z.string().trim().min(1).max(120),
        examType: examTypeSchema,
        termNumber: z.number().int().min(1).max(10).nullable().optional(),
        weightPercentage: z
          .number()
          .min(0)
          .max(100)
          .nullable()
          .optional(),
        startDate: z.coerce.date().nullable().optional(),
        endDate: z.coerce.date().nullable().optional(),
        resultPublishDate: z.coerce.date().nullable().optional(),
        notes: z.string().trim().max(500).optional(),
        classes: z
          .array(
            z.object({
              classId: z.string().min(1),
              subjects: z
                .array(
                  z.object({
                    subjectId: z.string().min(1),
                    maxMarks: z.number().int().min(1).max(1000),
                    passingMarks: z.number().int().min(0).max(1000),
                    weightInTotal: z.number().min(0).max(100).default(100),
                    examDate: z.coerce.date().nullable().optional(),
                  }),
                )
                .min(1),
            }),
          )
          .min(1),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_exams");
      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      const yearId = await resolveActiveYearId(
        ctx.db,
        ctx.currentInstitution.id,
      );

      // Validate the term belongs to this branch when supplied. Null is
      // allowed for backwards-compat with branches that never set terms.
      if (input.academicTermId) {
        const [termRow] = await ctx.db
          .select({ id: academicTerms.id })
          .from(academicTerms)
          .where(
            and(
              eq(academicTerms.id, input.academicTermId),
              eq(academicTerms.branchId, input.branchId),
              isNull(academicTerms.deletedAt),
            ),
          )
          .limit(1);
        if (!termRow) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Academic term doesn't belong to this branch.",
          });
        }
      }

      // Validate every class belongs to this branch.
      const classIds = input.classes.map((c) => c.classId);
      const ownedClasses = await ctx.db
        .select({ id: classes.id })
        .from(classes)
        .where(
          and(
            inArray(classes.id, classIds),
            eq(classes.branchId, input.branchId),
          ),
        );
      if (ownedClasses.length !== classIds.length) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "One or more classes don't belong to this branch.",
        });
      }

      // Validate every subject belongs to this institution.
      const subjectIds = Array.from(
        new Set(
          input.classes.flatMap((c) =>
            c.subjects.map((s) => s.subjectId),
          ),
        ),
      );
      const ownedSubjects = await ctx.db
        .select({ id: subjects.id })
        .from(subjects)
        .where(
          and(
            inArray(subjects.id, subjectIds),
            eq(subjects.institutionId, ctx.currentInstitution.id),
          ),
        );
      if (ownedSubjects.length !== subjectIds.length) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "One or more subjects don't belong to this institution.",
        });
      }

      const result = await ctx.db.transaction(async (tx) => {
        const [created] = await tx
          .insert(exams)
          .values({
            branchId: input.branchId,
            academicYearId: yearId,
            academicTermId: input.academicTermId ?? null,
            name: input.name,
            examType: input.examType,
            termNumber: input.termNumber ?? null,
            weightPercentage:
              input.weightPercentage !== undefined &&
              input.weightPercentage !== null
                ? input.weightPercentage.toFixed(2)
                : null,
            startDate: input.startDate
              ? input.startDate.toISOString().slice(0, 10)
              : null,
            endDate: input.endDate
              ? input.endDate.toISOString().slice(0, 10)
              : null,
            resultPublishDate: input.resultPublishDate
              ? input.resultPublishDate.toISOString().slice(0, 10)
              : null,
            notes: input.notes ?? null,
          })
          .returning();
        if (!created) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

        const inserts: (typeof examSubjects.$inferInsert)[] = [];
        for (const c of input.classes) {
          c.subjects.forEach((s, idx) => {
            inserts.push({
              examId: created.id,
              classId: c.classId,
              subjectId: s.subjectId,
              maxMarks: s.maxMarks,
              passingMarks: s.passingMarks,
              weightInTotal: s.weightInTotal.toFixed(2),
              examDate: s.examDate
                ? s.examDate.toISOString().slice(0, 10)
                : null,
              displayOrder: idx,
            });
          });
        }
        if (inserts.length > 0) {
          await tx.insert(examSubjects).values(inserts);
        }
        return created;
      });

      await logAction({
        ctx,
        action: "exam.created",
        entityType: "exam",
        entityId: result.id,
        entityLabel: result.name,
        branchId: input.branchId,
        details: {
          examType: input.examType,
          classCount: input.classes.length,
        },
      });

      return result;
    }),

  update: tenantProcedure
    .input(
      z.object({
        id: z.string().min(1),
        academicTermId: z.string().min(1).nullable().optional(),
        name: z.string().trim().min(1).max(120).optional(),
        startDate: z.coerce.date().nullable().optional(),
        endDate: z.coerce.date().nullable().optional(),
        resultPublishDate: z.coerce.date().nullable().optional(),
        weightPercentage: z.number().min(0).max(100).nullable().optional(),
        notes: z.string().trim().max(500).nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_exams");
      const found = await getExamInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });
      if (input.academicTermId) {
        const [termRow] = await ctx.db
          .select({ id: academicTerms.id })
          .from(academicTerms)
          .where(
            and(
              eq(academicTerms.id, input.academicTermId),
              eq(academicTerms.branchId, found.exam.branchId),
              isNull(academicTerms.deletedAt),
            ),
          )
          .limit(1);
        if (!termRow) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Academic term doesn't belong to this branch.",
          });
        }
      }
      const [updated] = await ctx.db
        .update(exams)
        .set({
          ...(input.academicTermId !== undefined
            ? { academicTermId: input.academicTermId }
            : {}),
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.startDate !== undefined
            ? {
                startDate: input.startDate
                  ? input.startDate.toISOString().slice(0, 10)
                  : null,
              }
            : {}),
          ...(input.endDate !== undefined
            ? {
                endDate: input.endDate
                  ? input.endDate.toISOString().slice(0, 10)
                  : null,
              }
            : {}),
          ...(input.resultPublishDate !== undefined
            ? {
                resultPublishDate: input.resultPublishDate
                  ? input.resultPublishDate.toISOString().slice(0, 10)
                  : null,
              }
            : {}),
          ...(input.weightPercentage !== undefined
            ? {
                weightPercentage:
                  input.weightPercentage === null
                    ? null
                    : input.weightPercentage.toFixed(2),
              }
            : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
          updatedAt: new Date(),
        })
        .where(eq(exams.id, input.id))
        .returning();
      return updated;
    }),

  cloneExam: tenantProcedure
    .input(
      z.object({
        examId: z.string().min(1),
        newName: z.string().trim().min(1).max(120),
        startDate: z.coerce.date().nullable().optional(),
        endDate: z.coerce.date().nullable().optional(),
        resultPublishDate: z.coerce.date().nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_exams");
      const found = await getExamInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.examId,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      const subjectsRows = await ctx.db
        .select()
        .from(examSubjects)
        .where(eq(examSubjects.examId, found.exam.id));

      return ctx.db.transaction(async (tx) => {
        const [created] = await tx
          .insert(exams)
          .values({
            branchId: found.exam.branchId,
            academicYearId: found.exam.academicYearId,
            name: input.newName,
            examType: found.exam.examType,
            termNumber: found.exam.termNumber,
            weightPercentage: found.exam.weightPercentage,
            startDate: input.startDate
              ? input.startDate.toISOString().slice(0, 10)
              : null,
            endDate: input.endDate
              ? input.endDate.toISOString().slice(0, 10)
              : null,
            resultPublishDate: input.resultPublishDate
              ? input.resultPublishDate.toISOString().slice(0, 10)
              : null,
            notes: found.exam.notes,
          })
          .returning();
        if (!created) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

        if (subjectsRows.length > 0) {
          await tx.insert(examSubjects).values(
            subjectsRows.map((s) => ({
              examId: created.id,
              classId: s.classId,
              subjectId: s.subjectId,
              maxMarks: s.maxMarks,
              passingMarks: s.passingMarks,
              weightInTotal: s.weightInTotal,
              examDate: null,
              displayOrder: s.displayOrder,
            })),
          );
        }
        return created;
      });
    }),

  markAsInProgress: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_exams");
      const found = await getExamInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });
      const [updated] = await ctx.db
        .update(exams)
        .set({ status: "in_progress", updatedAt: new Date() })
        .where(eq(exams.id, input.id))
        .returning();
      return updated;
    }),

  openMarksEntry: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_exams");
      const found = await getExamInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });
      const [updated] = await ctx.db
        .update(exams)
        .set({ status: "marks_entry", updatedAt: new Date() })
        .where(eq(exams.id, input.id))
        .returning();
      return updated;
    }),

  publishResults: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_exams");
      const found = await getExamInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      // Get all students taking this exam (one per class involved).
      const examClassRows = await ctx.db
        .selectDistinct({ classId: examSubjects.classId })
        .from(examSubjects)
        .where(eq(examSubjects.examId, found.exam.id));
      const classIds = examClassRows.map((r) => r.classId);
      if (classIds.length === 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Exam has no subjects configured.",
        });
      }

      const studentRows = await ctx.db
        .select({
          id: students.id,
          classId: students.currentClassId,
          sectionId: students.currentSectionId,
        })
        .from(students)
        .where(
          and(
            inArray(students.currentClassId, classIds),
            eq(students.admissionStatus, "enrolled"),
            isNull(students.deletedAt),
          ),
        );

      // Compute + persist each student's result row outside a single
      // monster transaction — Postgres handles the workload fine and a
      // single failed compute shouldn't roll back everyone else's. The
      // status update + audit log run after.
      for (const s of studentRows) {
        if (!s.classId) continue;
        const result = await computeStudentResult({
          examId: found.exam.id,
          studentId: s.id,
          classId: s.classId,
          db: ctx.db,
        });
        const baseValues = {
          examId: found.exam.id,
          studentId: s.id,
          classId: s.classId,
          totalMarksObtained: result.totalMarksObtained.toFixed(2),
          totalMaxMarks: result.totalMaxMarks.toFixed(2),
          percentage: result.percentage.toFixed(2),
          gpa: result.gpa !== null ? result.gpa.toFixed(2) : null,
          letterGrade: result.letterGrade,
          gradeBandId: result.gradeBandId,
          resultStatus: result.resultStatus,
          subjectsFailed: result.subjectsFailed,
          isPublished: true,
          computedAt: new Date(),
        };
        const [existing] = await ctx.db
          .select({ id: examResults.id })
          .from(examResults)
          .where(
            and(
              eq(examResults.examId, found.exam.id),
              eq(examResults.studentId, s.id),
            ),
          )
          .limit(1);
        if (existing) {
          await ctx.db
            .update(examResults)
            .set(baseValues)
            .where(eq(examResults.id, existing.id));
        } else {
          await ctx.db.insert(examResults).values(baseValues);
        }
      }

      // Re-rank.
      for (const classId of classIds) {
        await computePositions({
          examId: found.exam.id,
          classId,
          db: ctx.db,
        });
      }
      const sectionIds = Array.from(
        new Set(
          studentRows
            .map((s) => s.sectionId)
            .filter(Boolean) as string[],
        ),
      );
      for (const sectionId of sectionIds) {
        await computeSectionPositions({
          examId: found.exam.id,
          sectionId,
          db: ctx.db,
        });
      }

      const [updated] = await ctx.db
        .update(exams)
        .set({
          status: "published",
          isResultsPublished: true,
          updatedAt: new Date(),
        })
        .where(eq(exams.id, input.id))
        .returning();

      await logAction({
        ctx,
        action: "exam.published",
        entityType: "exam",
        entityId: found.exam.id,
        entityLabel: found.exam.name,
        branchId: found.exam.branchId,
        details: { studentCount: studentRows.length },
      });

      // Fan result-published SMS / WhatsApp out to primary guardians.
      // Awaited so the audit log captures the count, but failures are
      // swallowed inside the helper so a comms hiccup doesn't undo the
      // publish.
      const fanout = await fireResultPublishedAlerts({
        db: ctx.db,
        institutionId: ctx.currentInstitution.id,
        branchId: found.exam.branchId,
        examId: found.exam.id,
      });
      if (fanout.attempted > 0) {
        await logAction({
          ctx,
          action: "communication.bulk_sent_results",
          entityType: "exam",
          entityId: found.exam.id,
          entityLabel: found.exam.name,
          branchId: found.exam.branchId,
          details: fanout,
        });
      }

      return updated;
    }),

  unpublishResults: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_exams");
      const found = await getExamInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      await ctx.db
        .update(examResults)
        .set({ isPublished: false })
        .where(eq(examResults.examId, input.id));

      const [updated] = await ctx.db
        .update(exams)
        .set({
          status: "marks_entry",
          isResultsPublished: false,
          updatedAt: new Date(),
        })
        .where(eq(exams.id, input.id))
        .returning();

      await logAction({
        ctx,
        action: "exam.unpublished",
        entityType: "exam",
        entityId: found.exam.id,
        entityLabel: found.exam.name,
        branchId: found.exam.branchId,
      });

      return updated;
    }),

  // Compute the test rollup grid for an exam — one row per student per
  // subject in the exam, with auto-computed totals from class_test_results
  // within the exam's academic term, plus any existing manual overrides.
  // The UI lays this alongside exam marks; the operator can flip cells
  // to manual override and persist via saveTestRollup.
  //
  // Returns auto and override values separately so the UI can badge
  // each cell. When the exam has no academic_term_id, every auto value
  // is zero (no rollup possible — there's no scope to pull from).
  computeTestRollup: tenantProcedure
    .input(z.object({ examId: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_exams");
      const found = await getExamInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.examId,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      // Subjects in this exam, with class FK so we know which roster to
      // compute against. Join subjects to pick up the catalog name.
      const examSubjectRows = await ctx.db
        .select({
          examSubject: examSubjects,
          subject: subjects,
        })
        .from(examSubjects)
        .innerJoin(subjects, eq(subjects.id, examSubjects.subjectId))
        .where(eq(examSubjects.examId, found.exam.id));

      if (examSubjectRows.length === 0) {
        return {
          rollupEnabled: false,
          weightPercent: 0,
          rows: [] as Array<{
            studentId: string;
            classId: string;
            subjectId: string;
            subjectName: string;
            autoTotalMarks: number;
            autoObtainedMarks: number;
            overrideId: string | null;
            isManualOverride: boolean;
            overrideTotalMarks: number | null;
            overrideObtainedMarks: number | null;
          }>,
        };
      }

      // Roster: every enrolled student in any class this exam touches.
      const classIds = Array.from(
        new Set(examSubjectRows.map((r) => r.examSubject.classId)),
      );
      const roster = await ctx.db
        .select({
          id: students.id,
          classId: students.currentClassId,
        })
        .from(students)
        .where(
          and(
            inArray(students.currentClassId, classIds),
            eq(students.admissionStatus, "enrolled"),
            isNull(students.deletedAt),
          ),
        );

      // Pull class-test results joined to the test + subject for this
      // exam's academic term. When the exam isn't attached to a term
      // we deliberately return empty — the UI shows zeros so the
      // operator can still apply manual overrides.
      const testResultRows = found.exam.academicTermId
        ? await ctx.db
            .select({
              studentId: classTestResults.studentId,
              subjectId: classTestSubjects.subjectId,
              subjectName: classTestSubjects.subjectName,
              maxMarks: classTestSubjects.maxMarks,
              marksObtained: classTestResults.marksObtained,
              isAbsent: classTestResults.isAbsent,
              testClassId: classTests.classId,
            })
            .from(classTestResults)
            .innerJoin(
              classTestSubjects,
              eq(classTestSubjects.id, classTestResults.classTestSubjectId),
            )
            .innerJoin(
              classTests,
              eq(classTests.id, classTestResults.classTestId),
            )
            .where(
              and(
                eq(classTests.academicTermId, found.exam.academicTermId),
                inArray(classTests.classId, classIds),
                isNull(classTests.deletedAt),
              ),
            )
        : [];

      // Index sums by (studentId, subjectId or subjectName fallback).
      // We group tests by subjectId when present, otherwise by the
      // free-text subjectName — keeps ad-hoc tests in their own bucket.
      const subjectKey = (
        subjectId: string | null,
        subjectName: string,
      ): string => subjectId ?? `name:${subjectName}`;
      type Bucket = { total: number; obtained: number };
      const sums = new Map<string, Map<string, Bucket>>();
      for (const r of testResultRows) {
        const key = subjectKey(r.subjectId, r.subjectName);
        const inner = sums.get(r.studentId) ?? new Map<string, Bucket>();
        const cur = inner.get(key) ?? { total: 0, obtained: 0 };
        cur.total += r.maxMarks;
        if (!r.isAbsent && r.marksObtained !== null) {
          cur.obtained += Number(r.marksObtained);
        }
        inner.set(key, cur);
        sums.set(r.studentId, inner);
      }

      // Existing override rows for this exam.
      const overrideRows = await ctx.db
        .select()
        .from(examTestRollupMarks)
        .where(eq(examTestRollupMarks.examId, found.exam.id));
      const overrideMap = new Map<string, (typeof overrideRows)[number]>();
      for (const o of overrideRows) {
        overrideMap.set(
          `${o.studentId}::${subjectKey(o.subjectId, o.subjectName)}`,
          o,
        );
      }

      // Emit one row per (student, subject) where the student's class
      // matches the exam subject's class. Subjects are keyed by id when
      // available so multi-class exams stay tidy.
      const out: Array<{
        studentId: string;
        classId: string;
        subjectId: string;
        subjectName: string;
        autoTotalMarks: number;
        autoObtainedMarks: number;
        overrideId: string | null;
        isManualOverride: boolean;
        overrideTotalMarks: number | null;
        overrideObtainedMarks: number | null;
      }> = [];

      const subjectsByClass = new Map<
        string,
        { id: string; name: string }[]
      >();
      for (const r of examSubjectRows) {
        const list = subjectsByClass.get(r.examSubject.classId) ?? [];
        list.push({ id: r.subject.id, name: r.subject.name });
        subjectsByClass.set(r.examSubject.classId, list);
      }

      for (const s of roster) {
        if (!s.classId) continue;
        const subjectsForClass = subjectsByClass.get(s.classId) ?? [];
        for (const subj of subjectsForClass) {
          const key = subjectKey(subj.id, subj.name);
          const auto = sums.get(s.id)?.get(key) ?? { total: 0, obtained: 0 };
          const override = overrideMap.get(`${s.id}::${key}`);
          out.push({
            studentId: s.id,
            classId: s.classId,
            subjectId: subj.id,
            subjectName: subj.name,
            autoTotalMarks: auto.total,
            autoObtainedMarks: auto.obtained,
            overrideId: override?.id ?? null,
            isManualOverride: !!override?.isManualOverride,
            overrideTotalMarks: override
              ? Number(override.testTotalMarks)
              : null,
            overrideObtainedMarks: override
              ? Number(override.testObtainedMarks)
              : null,
          });
        }
      }

      return {
        rollupEnabled: found.branch.testsRollupEnabled,
        weightPercent: found.branch.testsWeightPercent,
        rows: out,
      };
    }),

  // Persist manual overrides for the test rollup grid. Each row is
  // upserted on (exam_id, student_id, subject_name). Setting
  // isManualOverride to false acts as a "reset to auto" — the row is
  // hard-deleted so the next compute reflects the latest test results.
  saveTestRollup: tenantProcedure
    .input(
      z.object({
        examId: z.string().min(1),
        rows: z
          .array(
            z.object({
              studentId: z.string().min(1),
              subjectId: z.string().min(1).nullable(),
              subjectName: z.string().trim().min(1).max(120),
              testTotalMarks: z.number().min(0).max(10000),
              testObtainedMarks: z.number().min(0).max(10000),
              isManualOverride: z.boolean(),
            }),
          )
          .max(2000),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_exams");
      const found = await getExamInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.examId,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      let saved = 0;
      let cleared = 0;
      await ctx.db.transaction(async (tx) => {
        for (const r of input.rows) {
          const [existing] = await tx
            .select()
            .from(examTestRollupMarks)
            .where(
              and(
                eq(examTestRollupMarks.examId, found.exam.id),
                eq(examTestRollupMarks.studentId, r.studentId),
                eq(examTestRollupMarks.subjectName, r.subjectName),
              ),
            )
            .limit(1);

          if (!r.isManualOverride) {
            if (existing) {
              await tx
                .delete(examTestRollupMarks)
                .where(eq(examTestRollupMarks.id, existing.id));
              cleared++;
            }
            continue;
          }

          if (existing) {
            await tx
              .update(examTestRollupMarks)
              .set({
                subjectId: r.subjectId,
                testTotalMarks: r.testTotalMarks.toFixed(2),
                testObtainedMarks: r.testObtainedMarks.toFixed(2),
                isManualOverride: true,
                updatedAt: new Date(),
              })
              .where(eq(examTestRollupMarks.id, existing.id));
          } else {
            await tx.insert(examTestRollupMarks).values({
              examId: found.exam.id,
              studentId: r.studentId,
              subjectId: r.subjectId,
              subjectName: r.subjectName,
              testTotalMarks: r.testTotalMarks.toFixed(2),
              testObtainedMarks: r.testObtainedMarks.toFixed(2),
              isManualOverride: true,
            });
          }
          saved++;
        }
      });
      return { saved, cleared };
    }),

  archive: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_exams");
      const found = await getExamInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });
      const [updated] = await ctx.db
        .update(exams)
        .set({ status: "archived", updatedAt: new Date() })
        .where(eq(exams.id, input.id))
        .returning();
      return updated;
    }),

});
