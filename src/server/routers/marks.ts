// Marks router. Reads return the entry grid; writes flow through
// enterMark / bulkEnterMarks. The router refuses writes once an exam
// is published — corrections must go through unpublishResults first.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { router, tenantProcedure } from "../trpc";
import { branches } from "@/db/schema/branches";
import { institutions } from "@/db/schema/institutions";
import { classes, sections } from "@/db/schema/classes";
import { students, guardians, studentGuardians } from "@/db/schema/people";
import {
  exams,
  examSubjects,
  studentMarks,
  examResults,
  examTestRollupMarks,
  subjects,
} from "@/db/schema/exams";
import {
  classTests,
  classTestSubjects,
  classTestResults,
} from "@/db/schema/class-tests";
import { academicTerms } from "@/db/schema/academic-terms";
import { academicYears, gradeBands } from "@/db/schema/academics";
import {
  attendanceRecords,
  attendanceSessions,
} from "@/db/schema/attendance";
import { requirePermission, type Role } from "@/lib/permissions";
import { logAction } from "@/lib/audit";

// Shared helper: fetches the branding columns, the grade-bands list for
// the exam's academic year, and a batched attendance summary for the
// given students. Centralised so getResultCard (single) and
// getResultCardsBatch return the exact same enrichment shape — the
// redesigned <ResultCard /> reads these and degrades cleanly when any
// piece is missing.
async function loadResultCardExtras(input: {
  db: typeof import("@/db").db;
  institutionId: string;
  examRow: typeof exams.$inferSelect;
  studentIds: string[];
}) {
  const { db, institutionId, examRow, studentIds } = input;

  // Branding overrides from the institution row. logoUrl is also pulled
  // by the existing institution SELECT in the caller; we duplicate the
  // read here so this helper is self-contained.
  const [inst] = await db
    .select({
      primary: institutions.primaryColorOverride,
      accent: institutions.accentColorOverride,
      logoUrl: institutions.logoUrl,
    })
    .from(institutions)
    .where(eq(institutions.id, institutionId))
    .limit(1);
  const branding = {
    primary: inst?.primary ?? null,
    accent: inst?.accent ?? null,
    logoUrl: inst?.logoUrl ?? null,
  };

  // Grade bands from the academic year's default scale. Empty list when
  // no scale is configured — the card then falls back to the cached
  // overall letterGrade only and hides the per-subject grade column.
  const [year] = await db
    .select({
      scaleId: academicYears.defaultGradingScaleId,
      startDate: academicYears.startDate,
    })
    .from(academicYears)
    .where(eq(academicYears.id, examRow.academicYearId))
    .limit(1);
  const bandsRows = year?.scaleId
    ? await db
        .select({
          grade: gradeBands.grade,
          minPct: gradeBands.minPct,
          maxPct: gradeBands.maxPct,
          gp: gradeBands.gp,
          isPass: gradeBands.isPass,
          displayOrder: gradeBands.displayOrder,
        })
        .from(gradeBands)
        .where(eq(gradeBands.gradingScaleId, year.scaleId))
        .orderBy(asc(gradeBands.displayOrder), desc(gradeBands.minPct))
    : [];

  // Attendance summary: count records for the academic year window
  // [year.startDate, min(today, exam.resultPublishDate)]. "Present"
  // includes late + half-day + excused (the same buckets Pakistani
  // schools usually treat as attended); the denominator excludes
  // 'not_marked' so unfilled cells don't drag the percentage down. One
  // grouped query regardless of class size. Students with zero marked
  // records simply don't appear in the map — the card omits the line
  // cleanly rather than showing a fake 0%.
  const attendanceByStudent = new Map<
    string,
    { present: number; total: number; percentage: number }
  >();
  if (studentIds.length > 0 && year?.startDate) {
    const today = new Date().toISOString().slice(0, 10);
    const cutoff =
      examRow.resultPublishDate && examRow.resultPublishDate < today
        ? examRow.resultPublishDate
        : today;
    const attRows = await db
      .select({
        studentId: attendanceRecords.studentId,
        present: sql<number>`count(*) filter (where ${attendanceRecords.status} in ('present','late','half_day','excused'))::int`,
        total: sql<number>`count(*) filter (where ${attendanceRecords.status} != 'not_marked')::int`,
      })
      .from(attendanceRecords)
      .innerJoin(
        attendanceSessions,
        eq(attendanceSessions.id, attendanceRecords.sessionId),
      )
      .where(
        and(
          inArray(attendanceRecords.studentId, studentIds),
          eq(attendanceSessions.academicYearId, examRow.academicYearId),
          gte(attendanceSessions.date, year.startDate),
          lte(attendanceSessions.date, cutoff),
        ),
      )
      .groupBy(attendanceRecords.studentId);
    for (const r of attRows) {
      const total = Number(r.total);
      const present = Number(r.present);
      if (total > 0) {
        attendanceByStudent.set(r.studentId, {
          present,
          total,
          percentage: Math.round((present / total) * 1000) / 10,
        });
      }
    }
  }

  return { branding, gradeBands: bandsRows, attendanceByStudent };
}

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
      and(eq(exams.id, examId), eq(branches.institutionId, institutionId)),
    )
    .limit(1);
  return row ?? null;
}

async function getExamSubjectInTenant(
  database: typeof import("@/db").db,
  institutionId: string,
  examSubjectId: string,
) {
  const [row] = await database
    .select({
      examSubject: examSubjects,
      exam: exams,
      branch: branches,
    })
    .from(examSubjects)
    .innerJoin(exams, eq(exams.id, examSubjects.examId))
    .innerJoin(branches, eq(branches.id, exams.branchId))
    .where(
      and(
        eq(examSubjects.id, examSubjectId),
        eq(branches.institutionId, institutionId),
      ),
    )
    .limit(1);
  return row ?? null;
}

export const marksRouter = router({
  // Returns the grid for one exam × class. Optionally filtered to one
  // subject, which is what the per-subject Excel-style entry mode uses.
  getMarksGrid: tenantProcedure
    .input(
      z.object({
        examId: z.string().min(1),
        classId: z.string().min(1),
        subjectId: z.string().min(1).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_exams");
      const found = await getExamInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.examId,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      const subjectConds = [
        eq(examSubjects.examId, input.examId),
        eq(examSubjects.classId, input.classId),
      ];
      if (input.subjectId)
        subjectConds.push(eq(examSubjects.subjectId, input.subjectId));

      const examSubjectRows = await ctx.db
        .select({
          examSubject: examSubjects,
          subject: subjects,
        })
        .from(examSubjects)
        .innerJoin(subjects, eq(subjects.id, examSubjects.subjectId))
        .where(and(...subjectConds))
        .orderBy(
          asc(examSubjects.displayOrder),
          asc(subjects.name),
        );

      if (examSubjectRows.length === 0) {
        return {
          exam: found.exam,
          examSubjects: [],
          students: [],
          marks: {},
        };
      }

      const studentRows = await ctx.db
        .select({
          id: students.id,
          firstName: students.firstName,
          lastName: students.lastName,
          rollNumber: students.rollNumber,
          grNumber: students.grNumber,
          sectionId: students.currentSectionId,
        })
        .from(students)
        .where(
          and(
            eq(students.currentClassId, input.classId),
            eq(students.admissionStatus, "enrolled"),
            isNull(students.deletedAt),
          ),
        )
        .orderBy(asc(students.rollNumber), asc(students.firstName));

      const examSubjectIds = examSubjectRows.map((r) => r.examSubject.id);
      const markRows =
        examSubjectIds.length && studentRows.length
          ? await ctx.db
              .select()
              .from(studentMarks)
              .where(
                and(
                  inArray(studentMarks.examSubjectId, examSubjectIds),
                  inArray(
                    studentMarks.studentId,
                    studentRows.map((s) => s.id),
                  ),
                ),
              )
          : [];

      // marks[studentId][examSubjectId] = row
      const grid: Record<string, Record<string, (typeof markRows)[number]>> = {};
      for (const m of markRows) {
        if (!grid[m.studentId]) grid[m.studentId] = {};
        grid[m.studentId][m.examSubjectId] = m;
      }

      return {
        exam: found.exam,
        examSubjects: examSubjectRows,
        students: studentRows,
        marks: grid,
      };
    }),

  enterMark: tenantProcedure
    .input(
      z.object({
        examSubjectId: z.string().min(1),
        studentId: z.string().min(1),
        marksObtained: z.number().min(0).max(10000).nullable().optional(),
        isAbsent: z.boolean().default(false),
        remarks: z.string().trim().max(500).nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_exams");
      const found = await getExamSubjectInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.examSubjectId,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });
      if (found.exam.status === "published") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Results are published. Unpublish before editing marks.",
        });
      }
      if (found.exam.status === "archived") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Exam is archived.",
        });
      }
      if (
        input.marksObtained !== null &&
        input.marksObtained !== undefined &&
        input.marksObtained > found.examSubject.maxMarks
      ) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `Marks cannot exceed max marks (${found.examSubject.maxMarks}).`,
        });
      }

      const [existing] = await ctx.db
        .select({ id: studentMarks.id })
        .from(studentMarks)
        .where(
          and(
            eq(studentMarks.examSubjectId, input.examSubjectId),
            eq(studentMarks.studentId, input.studentId),
          ),
        )
        .limit(1);
      const valuesBase = {
        marksObtained: input.isAbsent
          ? null
          : input.marksObtained !== null && input.marksObtained !== undefined
            ? input.marksObtained.toFixed(2)
            : null,
        isAbsent: input.isAbsent,
        remarks: input.remarks ?? null,
        enteredByUserId: ctx.user.id,
        enteredAt: new Date(),
        updatedAt: new Date(),
      };
      if (existing) {
        const [updated] = await ctx.db
          .update(studentMarks)
          .set(valuesBase)
          .where(eq(studentMarks.id, existing.id))
          .returning();
        return updated;
      }
      const [created] = await ctx.db
        .insert(studentMarks)
        .values({
          examSubjectId: input.examSubjectId,
          studentId: input.studentId,
          ...valuesBase,
        })
        .returning();
      return created;
    }),

  bulkEnterMarks: tenantProcedure
    .input(
      z.object({
        examSubjectId: z.string().min(1),
        marks: z
          .array(
            z.object({
              studentId: z.string().min(1),
              marksObtained: z.number().min(0).max(10000).nullable().optional(),
              isAbsent: z.boolean().default(false),
              remarks: z.string().trim().max(500).nullable().optional(),
            }),
          )
          .min(1)
          .max(500),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_exams");
      const found = await getExamSubjectInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.examSubjectId,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });
      if (found.exam.status === "published") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Results are published. Unpublish before editing marks.",
        });
      }
      if (found.exam.status === "archived") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Exam is archived.",
        });
      }

      let saved = 0;
      await ctx.db.transaction(async (tx) => {
        const existing = await tx
          .select({
            id: studentMarks.id,
            studentId: studentMarks.studentId,
          })
          .from(studentMarks)
          .where(
            and(
              eq(studentMarks.examSubjectId, input.examSubjectId),
              inArray(
                studentMarks.studentId,
                input.marks.map((m) => m.studentId),
              ),
            ),
          );
        const existingMap = new Map(existing.map((e) => [e.studentId, e.id]));

        for (const m of input.marks) {
          if (
            m.marksObtained !== null &&
            m.marksObtained !== undefined &&
            m.marksObtained > found.examSubject.maxMarks
          ) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: `Marks for one student exceed max (${found.examSubject.maxMarks}).`,
            });
          }
          const values = {
            marksObtained: m.isAbsent
              ? null
              : m.marksObtained !== null && m.marksObtained !== undefined
                ? m.marksObtained.toFixed(2)
                : null,
            isAbsent: m.isAbsent,
            remarks: m.remarks ?? null,
            enteredByUserId: ctx.user.id,
            enteredAt: new Date(),
            updatedAt: new Date(),
          };
          const eid = existingMap.get(m.studentId);
          if (eid) {
            await tx
              .update(studentMarks)
              .set(values)
              .where(eq(studentMarks.id, eid));
          } else {
            await tx.insert(studentMarks).values({
              examSubjectId: input.examSubjectId,
              studentId: m.studentId,
              ...values,
            });
          }
          saved += 1;
        }
      });

      await logAction({
        ctx,
        action: "marks.bulk_entered",
        entityType: "exam_subject",
        entityId: input.examSubjectId,
        branchId: found.exam.branchId,
        details: { count: saved },
      });

      return { saved };
    }),

  getStudentResult: tenantProcedure
    .input(
      z.object({
        examId: z.string().min(1),
        studentId: z.string().min(1),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_exams");
      const found = await getExamInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.examId,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      const [student] = await ctx.db
        .select()
        .from(students)
        .where(eq(students.id, input.studentId))
        .limit(1);
      if (!student) throw new TRPCError({ code: "NOT_FOUND" });
      if (!student.currentClassId)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Student has no class assigned.",
        });

      const examSubjectRows = await ctx.db
        .select({
          examSubject: examSubjects,
          subject: subjects,
        })
        .from(examSubjects)
        .innerJoin(subjects, eq(subjects.id, examSubjects.subjectId))
        .where(
          and(
            eq(examSubjects.examId, input.examId),
            eq(examSubjects.classId, student.currentClassId),
          ),
        )
        .orderBy(asc(examSubjects.displayOrder), asc(subjects.name));

      const examSubjectIds = examSubjectRows.map((r) => r.examSubject.id);
      const markRows = examSubjectIds.length
        ? await ctx.db
            .select()
            .from(studentMarks)
            .where(
              and(
                eq(studentMarks.studentId, input.studentId),
                inArray(studentMarks.examSubjectId, examSubjectIds),
              ),
            )
        : [];
      const markBySubject = new Map(
        markRows.map((m) => [m.examSubjectId, m]),
      );

      const [resultRow] = await ctx.db
        .select()
        .from(examResults)
        .where(
          and(
            eq(examResults.examId, input.examId),
            eq(examResults.studentId, input.studentId),
          ),
        )
        .limit(1);

      const [klass] = await ctx.db
        .select()
        .from(classes)
        .where(eq(classes.id, student.currentClassId))
        .limit(1);
      const [section] = student.currentSectionId
        ? await ctx.db
            .select()
            .from(sections)
            .where(eq(sections.id, student.currentSectionId))
            .limit(1)
        : [null];

      return {
        exam: found.exam,
        student,
        class: klass ?? null,
        section: section ?? null,
        subjects: examSubjectRows.map((es) => ({
          examSubject: es.examSubject,
          subject: es.subject,
          mark: markBySubject.get(es.examSubject.id) ?? null,
        })),
        result: resultRow ?? null,
      };
    }),

  getClassResults: tenantProcedure
    .input(
      z.object({
        examId: z.string().min(1),
        classId: z.string().min(1),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_exams");
      const found = await getExamInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.examId,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      const rows = await ctx.db
        .select({
          result: examResults,
          student: {
            id: students.id,
            firstName: students.firstName,
            lastName: students.lastName,
            rollNumber: students.rollNumber,
            grNumber: students.grNumber,
            sectionId: students.currentSectionId,
          },
        })
        .from(examResults)
        .innerJoin(students, eq(students.id, examResults.studentId))
        .where(
          and(
            eq(examResults.examId, input.examId),
            eq(examResults.classId, input.classId),
          ),
        )
        .orderBy(
          asc(examResults.positionInClass),
          asc(students.rollNumber),
        );
      return rows;
    }),

  // Result-card data for a single student. Bundles the institution
// header (logo, name, address) so the print page is one query away
// from rendering.
  getResultCard: tenantProcedure
    .input(
      z.object({
        examId: z.string().min(1),
        studentId: z.string().min(1),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_exams");
      const found = await getExamInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.examId,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      const [student] = await ctx.db
        .select()
        .from(students)
        .where(eq(students.id, input.studentId))
        .limit(1);
      if (!student || !student.currentClassId)
        throw new TRPCError({ code: "NOT_FOUND" });

      const [klass] = await ctx.db
        .select()
        .from(classes)
        .where(eq(classes.id, student.currentClassId))
        .limit(1);
      const [section] = student.currentSectionId
        ? await ctx.db
            .select()
            .from(sections)
            .where(eq(sections.id, student.currentSectionId))
            .limit(1)
        : [null];

      const [institution] = await ctx.db
        .select({
          id: institutions.id,
          name: institutions.name,
          logoUrl: institutions.logoUrl,
          city: institutions.city,
          contactPhone: institutions.contactPhone,
          contactEmail: institutions.contactEmail,
        })
        .from(institutions)
        .where(eq(institutions.id, ctx.currentInstitution.id))
        .limit(1);
      const [branchRow] = await ctx.db
        .select({
          id: branches.id,
          name: branches.name,
          address: branches.address,
          phone: branches.phone,
        })
        .from(branches)
        .where(eq(branches.id, found.exam.branchId))
        .limit(1);

      // Primary guardian: prefer the student_guardians row marked as
      // primary contact; fall back to the first guardian found.
      const guardianRows = await ctx.db
        .select({
          guardian: guardians,
          link: studentGuardians,
        })
        .from(studentGuardians)
        .innerJoin(
          guardians,
          eq(guardians.id, studentGuardians.guardianId),
        )
        .where(eq(studentGuardians.studentId, input.studentId));
      const primary =
        guardianRows.find((r) => r.guardian.isPrimaryContact) ??
        guardianRows.find(
          (r) => r.guardian.relationship === "father",
        ) ??
        guardianRows[0];

      const examSubjectRows = await ctx.db
        .select({
          examSubject: examSubjects,
          subject: subjects,
        })
        .from(examSubjects)
        .innerJoin(subjects, eq(subjects.id, examSubjects.subjectId))
        .where(
          and(
            eq(examSubjects.examId, input.examId),
            eq(examSubjects.classId, student.currentClassId),
          ),
        )
        .orderBy(asc(examSubjects.displayOrder), asc(subjects.name));

      const examSubjectIds = examSubjectRows.map((r) => r.examSubject.id);
      const markRows = examSubjectIds.length
        ? await ctx.db
            .select()
            .from(studentMarks)
            .where(
              and(
                eq(studentMarks.studentId, input.studentId),
                inArray(
                  studentMarks.examSubjectId,
                  examSubjectIds,
                ),
              ),
            )
        : [];
      const markBySubject = new Map(
        markRows.map((m) => [m.examSubjectId, m]),
      );

      const [resultRow] = await ctx.db
        .select()
        .from(examResults)
        .where(
          and(
            eq(examResults.examId, input.examId),
            eq(examResults.studentId, input.studentId),
          ),
        )
        .limit(1);

      // Academic term name (footer label on the card) — null when the
      // legacy exam wasn't attached to a term.
      const [termRow] = found.exam.academicTermId
        ? await ctx.db
            .select({ id: academicTerms.id, name: academicTerms.name })
            .from(academicTerms)
            .where(eq(academicTerms.id, found.exam.academicTermId))
            .limit(1)
        : [];

      // Per-subject rollup: prefer manual override rows; for subjects
      // without an override fall back to summing this student's
      // class_test_results across the same academic term.
      const rollupOverrides = await ctx.db
        .select()
        .from(examTestRollupMarks)
        .where(
          and(
            eq(examTestRollupMarks.examId, input.examId),
            eq(examTestRollupMarks.studentId, input.studentId),
          ),
        );
      const overrideByName = new Map(
        rollupOverrides.map((r) => [r.subjectName, r]),
      );

      // Auto sums per subject (only when the exam has a term).
      const testRows =
        found.exam.academicTermId && student.currentClassId
          ? await ctx.db
              .select({
                subjectId: classTestSubjects.subjectId,
                subjectName: classTestSubjects.subjectName,
                maxMarks: classTestSubjects.maxMarks,
                marksObtained: classTestResults.marksObtained,
                isAbsent: classTestResults.isAbsent,
              })
              .from(classTestResults)
              .innerJoin(
                classTestSubjects,
                eq(
                  classTestSubjects.id,
                  classTestResults.classTestSubjectId,
                ),
              )
              .innerJoin(
                classTests,
                eq(classTests.id, classTestResults.classTestId),
              )
              .where(
                and(
                  eq(
                    classTests.academicTermId,
                    found.exam.academicTermId,
                  ),
                  eq(classTests.classId, student.currentClassId),
                  eq(classTestResults.studentId, input.studentId),
                  isNull(classTests.deletedAt),
                ),
              )
          : [];
      const autoByName = new Map<
        string,
        { total: number; obtained: number }
      >();
      for (const r of testRows) {
        const cur = autoByName.get(r.subjectName) ?? { total: 0, obtained: 0 };
        cur.total += r.maxMarks;
        if (!r.isAbsent && r.marksObtained !== null) {
          cur.obtained += Number(r.marksObtained);
        }
        autoByName.set(r.subjectName, cur);
      }

      const extras = await loadResultCardExtras({
        db: ctx.db,
        institutionId: ctx.currentInstitution.id,
        examRow: found.exam,
        studentIds: [input.studentId],
      });

      return {
        institution: institution ?? null,
        branch: branchRow ?? null,
        // Carry the branch-level rollup config so the print template
        // can show or hide the rollup column without a separate query.
        testRollup: {
          enabled: found.branch.testsRollupEnabled,
          weightPercent: found.branch.testsWeightPercent,
          termName: termRow?.name ?? null,
        },
        exam: found.exam,
        student,
        class: klass ?? null,
        section: section ?? null,
        guardian: primary
          ? {
              firstName: primary.guardian.firstName,
              lastName: primary.guardian.lastName,
              relationship: primary.guardian.relationship,
              phone: primary.guardian.phonePrimary,
            }
          : null,
        subjects: examSubjectRows.map((es) => {
          const override = overrideByName.get(es.subject.name);
          const auto = autoByName.get(es.subject.name);
          const testObtained = override
            ? Number(override.testObtainedMarks)
            : (auto?.obtained ?? 0);
          const testTotal = override
            ? Number(override.testTotalMarks)
            : (auto?.total ?? 0);
          return {
            examSubject: es.examSubject,
            subject: es.subject,
            mark: markBySubject.get(es.examSubject.id) ?? null,
            testRollup: {
              obtained: testObtained,
              total: testTotal,
              isManualOverride: !!override?.isManualOverride,
            },
          };
        }),
        result: resultRow ?? null,
        // Phase K: branding for the redesigned card + grade-band list
        // for per-subject grade computation (Decision 1) and the legend
        // + attendance summary (null when no marked records exist).
        branding: extras.branding,
        gradeBands: extras.gradeBands,
        attendance:
          extras.attendanceByStudent.get(input.studentId) ?? null,
      };
    }),

  // Batch fetch of result cards for many students at once. Drives the
  // bulk-print page so the browser doesn't have to fan out N separate
  // queries (and hit query-batching limits) to render the print job.
  getResultCardsBatch: tenantProcedure
    .input(
      z.object({
        examId: z.string().min(1),
        studentIds: z.array(z.string().min(1)).min(1).max(500),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_exams");
      const found = await getExamInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.examId,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      const [institution] = await ctx.db
        .select({
          id: institutions.id,
          name: institutions.name,
          logoUrl: institutions.logoUrl,
          city: institutions.city,
          contactPhone: institutions.contactPhone,
          contactEmail: institutions.contactEmail,
        })
        .from(institutions)
        .where(eq(institutions.id, ctx.currentInstitution.id))
        .limit(1);
      const [branchRow] = await ctx.db
        .select({
          id: branches.id,
          name: branches.name,
          address: branches.address,
          phone: branches.phone,
        })
        .from(branches)
        .where(eq(branches.id, found.exam.branchId))
        .limit(1);

      const studentRows = await ctx.db
        .select()
        .from(students)
        .where(inArray(students.id, input.studentIds));

      const classIds = Array.from(
        new Set(
          studentRows
            .map((s) => s.currentClassId)
            .filter(Boolean) as string[],
        ),
      );
      const sectionIds = Array.from(
        new Set(
          studentRows
            .map((s) => s.currentSectionId)
            .filter(Boolean) as string[],
        ),
      );
      const classRows = classIds.length
        ? await ctx.db
            .select()
            .from(classes)
            .where(inArray(classes.id, classIds))
        : [];
      const sectionRows = sectionIds.length
        ? await ctx.db
            .select()
            .from(sections)
            .where(inArray(sections.id, sectionIds))
        : [];
      const classMap = new Map(classRows.map((c) => [c.id, c]));
      const sectionMap = new Map(sectionRows.map((s) => [s.id, s]));

      const examSubjectRows = classIds.length
        ? await ctx.db
            .select({
              examSubject: examSubjects,
              subject: subjects,
            })
            .from(examSubjects)
            .innerJoin(subjects, eq(subjects.id, examSubjects.subjectId))
            .where(
              and(
                eq(examSubjects.examId, input.examId),
                inArray(examSubjects.classId, classIds),
              ),
            )
            .orderBy(asc(examSubjects.displayOrder), asc(subjects.name))
        : [];

      const examSubjectsByClass = new Map<string, typeof examSubjectRows>();
      for (const r of examSubjectRows) {
        const list = examSubjectsByClass.get(r.examSubject.classId) ?? [];
        list.push(r);
        examSubjectsByClass.set(r.examSubject.classId, list);
      }

      const allExamSubjectIds = examSubjectRows.map((r) => r.examSubject.id);
      const markRows = allExamSubjectIds.length
        ? await ctx.db
            .select()
            .from(studentMarks)
            .where(
              and(
                inArray(studentMarks.examSubjectId, allExamSubjectIds),
                inArray(studentMarks.studentId, input.studentIds),
              ),
            )
        : [];
      const marksByStudent = new Map<
        string,
        Map<string, (typeof markRows)[number]>
      >();
      for (const m of markRows) {
        const cur = marksByStudent.get(m.studentId) ?? new Map();
        cur.set(m.examSubjectId, m);
        marksByStudent.set(m.studentId, cur);
      }

      const resultRows = await ctx.db
        .select()
        .from(examResults)
        .where(
          and(
            eq(examResults.examId, input.examId),
            inArray(examResults.studentId, input.studentIds),
          ),
        );
      const resultsByStudent = new Map(
        resultRows.map((r) => [r.studentId, r]),
      );

      // Academic term (footer name) + per-student-per-subject rollup
      // map. Override rows take precedence; we sum class_test_results
      // for everyone else so subjects without overrides still get a
      // value on the printed card.
      const [termRow] = found.exam.academicTermId
        ? await ctx.db
            .select({ name: academicTerms.name })
            .from(academicTerms)
            .where(eq(academicTerms.id, found.exam.academicTermId))
            .limit(1)
        : [];

      const rollupOverrides = await ctx.db
        .select()
        .from(examTestRollupMarks)
        .where(
          and(
            eq(examTestRollupMarks.examId, input.examId),
            inArray(examTestRollupMarks.studentId, input.studentIds),
          ),
        );
      const overridesByStudent = new Map<
        string,
        Map<string, (typeof rollupOverrides)[number]>
      >();
      for (const o of rollupOverrides) {
        const cur =
          overridesByStudent.get(o.studentId) ?? new Map();
        cur.set(o.subjectName, o);
        overridesByStudent.set(o.studentId, cur);
      }

      const autoTestRows =
        found.exam.academicTermId && classIds.length
          ? await ctx.db
              .select({
                studentId: classTestResults.studentId,
                subjectName: classTestSubjects.subjectName,
                maxMarks: classTestSubjects.maxMarks,
                marksObtained: classTestResults.marksObtained,
                isAbsent: classTestResults.isAbsent,
              })
              .from(classTestResults)
              .innerJoin(
                classTestSubjects,
                eq(
                  classTestSubjects.id,
                  classTestResults.classTestSubjectId,
                ),
              )
              .innerJoin(
                classTests,
                eq(classTests.id, classTestResults.classTestId),
              )
              .where(
                and(
                  eq(
                    classTests.academicTermId,
                    found.exam.academicTermId,
                  ),
                  inArray(classTests.classId, classIds),
                  inArray(classTestResults.studentId, input.studentIds),
                  isNull(classTests.deletedAt),
                ),
              )
          : [];
      const autoByStudent = new Map<
        string,
        Map<string, { total: number; obtained: number }>
      >();
      for (const r of autoTestRows) {
        const byName = autoByStudent.get(r.studentId) ?? new Map();
        const cur = byName.get(r.subjectName) ?? { total: 0, obtained: 0 };
        cur.total += r.maxMarks;
        if (!r.isAbsent && r.marksObtained !== null) {
          cur.obtained += Number(r.marksObtained);
        }
        byName.set(r.subjectName, cur);
        autoByStudent.set(r.studentId, byName);
      }

      // Primary guardian per student.
      const guardianLinks = await ctx.db
        .select({
          link: studentGuardians,
          guardian: guardians,
        })
        .from(studentGuardians)
        .innerJoin(guardians, eq(guardians.id, studentGuardians.guardianId))
        .where(inArray(studentGuardians.studentId, input.studentIds));
      const guardianByStudent = new Map<
        string,
        (typeof guardianLinks)[number]["guardian"]
      >();
      for (const r of guardianLinks) {
        const cur = guardianByStudent.get(r.link.studentId);
        if (!cur || r.guardian.isPrimaryContact) {
          guardianByStudent.set(r.link.studentId, r.guardian);
        }
      }

      // Maintain caller-supplied ordering so "top N" looks right on
      // the bulk page.
      const ordered = input.studentIds
        .map((id) => studentRows.find((s) => s.id === id))
        .filter((s): s is NonNullable<typeof s> => !!s);

      const extras = await loadResultCardExtras({
        db: ctx.db,
        institutionId: ctx.currentInstitution.id,
        examRow: found.exam,
        studentIds: input.studentIds,
      });

      return ordered.map((student) => {
        const klass = student.currentClassId
          ? classMap.get(student.currentClassId) ?? null
          : null;
        const section = student.currentSectionId
          ? sectionMap.get(student.currentSectionId) ?? null
          : null;
        const guardian = guardianByStudent.get(student.id) ?? null;
        const subjectsForClass = student.currentClassId
          ? examSubjectsByClass.get(student.currentClassId) ?? []
          : [];
        const studentMarkMap = marksByStudent.get(student.id) ?? new Map();
        const studentOverrides =
          overridesByStudent.get(student.id) ?? new Map();
        const studentAuto = autoByStudent.get(student.id) ?? new Map();
        return {
          institution: institution ?? null,
          branch: branchRow ?? null,
          testRollup: {
            enabled: found.branch.testsRollupEnabled,
            weightPercent: found.branch.testsWeightPercent,
            termName: termRow?.name ?? null,
          },
          exam: found.exam,
          student,
          class: klass,
          section,
          guardian: guardian
            ? {
                firstName: guardian.firstName,
                lastName: guardian.lastName,
                relationship: guardian.relationship,
                phone: guardian.phonePrimary,
              }
            : null,
          subjects: subjectsForClass.map((es) => {
            const override = studentOverrides.get(es.subject.name);
            const auto = studentAuto.get(es.subject.name);
            const testObtained = override
              ? Number(override.testObtainedMarks)
              : (auto?.obtained ?? 0);
            const testTotal = override
              ? Number(override.testTotalMarks)
              : (auto?.total ?? 0);
            return {
              examSubject: es.examSubject,
              subject: es.subject,
              mark: studentMarkMap.get(es.examSubject.id) ?? null,
              testRollup: {
                obtained: testObtained,
                total: testTotal,
                isManualOverride: !!override?.isManualOverride,
              },
            };
          }),
          result: resultsByStudent.get(student.id) ?? null,
          // Phase K extras: branding + grade bands are shared across
          // every card in the batch; attendance is per-student (null
          // when the student has no marked records in the window).
          branding: extras.branding,
          gradeBands: extras.gradeBands,
          attendance: extras.attendanceByStudent.get(student.id) ?? null,
        };
      });
    }),

  // Returns the list of student IDs (and lightweight headers) that
  // match a class+section+filter combo. The bulk print page then
  // renders one getResultCard per id; smaller, predictable payloads
  // beat one giant procedure.
  listResultCardCandidates: tenantProcedure
    .input(
      z.object({
        examId: z.string().min(1),
        classId: z.string().min(1).optional(),
        sectionId: z.string().min(1).optional(),
        onlyFailed: z.boolean().default(false),
        topN: z.number().int().min(1).max(500).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_exams");
      const found = await getExamInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.examId,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      const conds = [eq(examResults.examId, input.examId)];
      if (input.classId) conds.push(eq(examResults.classId, input.classId));

      const rows = await ctx.db
        .select({
          result: examResults,
          student: {
            id: students.id,
            firstName: students.firstName,
            lastName: students.lastName,
            rollNumber: students.rollNumber,
            grNumber: students.grNumber,
            sectionId: students.currentSectionId,
          },
        })
        .from(examResults)
        .innerJoin(students, eq(students.id, examResults.studentId))
        .where(and(...conds))
        .orderBy(asc(examResults.positionInClass));

      let filtered = rows;
      if (input.sectionId) {
        filtered = filtered.filter(
          (r) => r.student.sectionId === input.sectionId,
        );
      }
      if (input.onlyFailed) {
        filtered = filtered.filter(
          (r) =>
            r.result.resultStatus === "fail" ||
            r.result.resultStatus === "compartment",
        );
      }
      if (input.topN) {
        filtered = filtered.slice(0, input.topN);
      }
      return filtered;
    }),

  // Analytics endpoint #1 — class-level summary. Hands the analytics
  // tab numbers it needs without leaking individual marks.
  classPerformanceSummary: tenantProcedure
    .input(z.object({ examId: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_exams");
      const found = await getExamInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.examId,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      const rows = await ctx.db
        .select({
          result: examResults,
          student: {
            id: students.id,
            firstName: students.firstName,
            lastName: students.lastName,
            rollNumber: students.rollNumber,
          },
          class: classes,
        })
        .from(examResults)
        .innerJoin(students, eq(students.id, examResults.studentId))
        .innerJoin(classes, eq(classes.id, examResults.classId))
        .where(eq(examResults.examId, input.examId));

      const byClass = new Map<
        string,
        {
          classId: string;
          className: string;
          rows: typeof rows;
        }
      >();
      for (const r of rows) {
        const cur = byClass.get(r.class.id) ?? {
          classId: r.class.id,
          className: r.class.name,
          rows: [],
        };
        cur.rows.push(r);
        byClass.set(r.class.id, cur);
      }

      return Array.from(byClass.values()).map((g) => {
        const pcts = g.rows.map((r) => Number(r.result.percentage));
        const sorted = [...g.rows].sort(
          (a, b) =>
            Number(b.result.percentage) - Number(a.result.percentage),
        );
        const passCount = g.rows.filter(
          (r) => r.result.resultStatus === "pass",
        ).length;
        const failCount = g.rows.filter(
          (r) => r.result.resultStatus === "fail",
        ).length;
        const compartmentCount = g.rows.filter(
          (r) => r.result.resultStatus === "compartment",
        ).length;
        const absentCount = g.rows.filter(
          (r) => r.result.resultStatus === "absent",
        ).length;
        const avg =
          pcts.length > 0
            ? Math.round((pcts.reduce((a, b) => a + b, 0) / pcts.length) * 100) /
              100
            : 0;
        const max = pcts.length > 0 ? Math.max(...pcts) : 0;
        const min = pcts.length > 0 ? Math.min(...pcts) : 0;
        const median =
          pcts.length > 0
            ? (() => {
                const s = [...pcts].sort((a, b) => a - b);
                const m = Math.floor(s.length / 2);
                return s.length % 2 === 0
                  ? Math.round(((s[m - 1] + s[m]) / 2) * 100) / 100
                  : s[m];
              })()
            : 0;
        return {
          classId: g.classId,
          className: g.className,
          totalAppeared: g.rows.length,
          passCount,
          failCount,
          compartmentCount,
          absentCount,
          averagePercentage: avg,
          highestPercentage: max,
          lowestPercentage: min,
          medianPercentage: median,
          top3: sorted.slice(0, 3).map((r) => ({
            studentId: r.student.id,
            firstName: r.student.firstName,
            lastName: r.student.lastName,
            percentage: Number(r.result.percentage),
          })),
          bottom3: [...sorted]
            .reverse()
            .slice(0, 3)
            .map((r) => ({
              studentId: r.student.id,
              firstName: r.student.firstName,
              lastName: r.student.lastName,
              percentage: Number(r.result.percentage),
            })),
        };
      });
    }),

  // Analytics #2 — pass / fail per subject. Useful for spotting weak
  // subjects across the cohort.
  subjectPerformance: tenantProcedure
    .input(z.object({ examId: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_exams");
      const found = await getExamInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.examId,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      const rows = await ctx.db
        .select({
          examSubject: examSubjects,
          subject: subjects,
        })
        .from(examSubjects)
        .innerJoin(subjects, eq(subjects.id, examSubjects.subjectId))
        .where(eq(examSubjects.examId, input.examId));
      if (rows.length === 0) return [];

      const examSubjectIds = rows.map((r) => r.examSubject.id);
      const markRows = await ctx.db
        .select()
        .from(studentMarks)
        .where(inArray(studentMarks.examSubjectId, examSubjectIds));

      // Aggregate by subject (collapse across classes for the
      // institution-wide view).
      const bySubject = new Map<
        string,
        {
          subjectName: string;
          subjectCode: string;
          examSubjectIds: Set<string>;
          maxMarks: number;
          passingMarks: number;
        }
      >();
      for (const r of rows) {
        const cur =
          bySubject.get(r.subject.id) ?? {
            subjectName: r.subject.name,
            subjectCode: r.subject.code,
            examSubjectIds: new Set<string>(),
            maxMarks: r.examSubject.maxMarks,
            passingMarks: r.examSubject.passingMarks,
          };
        cur.examSubjectIds.add(r.examSubject.id);
        bySubject.set(r.subject.id, cur);
      }

      return Array.from(bySubject.entries()).map(([subjectId, info]) => {
        const subjectMarks = markRows.filter((m) =>
          info.examSubjectIds.has(m.examSubjectId),
        );
        const total = subjectMarks.length;
        const present = subjectMarks.filter(
          (m) =>
            !m.isAbsent &&
            m.marksObtained !== null &&
            m.marksObtained !== undefined,
        );
        const passCount = present.filter(
          (m) => Number(m.marksObtained) >= info.passingMarks,
        ).length;
        const failCount = present.length - passCount;
        const avg =
          present.length > 0
            ? Math.round(
                (present.reduce((a, m) => a + Number(m.marksObtained ?? 0), 0) /
                  present.length) *
                  100,
              ) / 100
            : 0;
        const passPct =
          present.length > 0
            ? Math.round((passCount / present.length) * 1000) / 10
            : 0;
        return {
          subjectId,
          subjectName: info.subjectName,
          subjectCode: info.subjectCode,
          totalStudents: total,
          presentCount: present.length,
          passCount,
          failCount,
          passPercentage: passPct,
          averageMarks: avg,
        };
      });
    }),

  // Analytics #3 — letter-grade distribution across the exam.
  gradeDistribution: tenantProcedure
    .input(z.object({ examId: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_exams");
      const found = await getExamInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.examId,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      const rows = await ctx.db
        .select({ letterGrade: examResults.letterGrade })
        .from(examResults)
        .where(eq(examResults.examId, input.examId));

      const counts = new Map<string, number>();
      for (const r of rows) {
        const key = r.letterGrade ?? "—";
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      const total = rows.length;
      return Array.from(counts.entries()).map(([grade, count]) => ({
        grade,
        count,
        percentage:
          total > 0 ? Math.round((count / total) * 1000) / 10 : 0,
      }));
    }),

  // Analytics #4 — at-risk students (>2 subjects failed OR overall < 50%).
  atRiskExamStudents: tenantProcedure
    .input(z.object({ examId: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_exams");
      const found = await getExamInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.examId,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      const rows = await ctx.db
        .select({
          result: examResults,
          student: {
            id: students.id,
            firstName: students.firstName,
            lastName: students.lastName,
            classId: students.currentClassId,
            sectionId: students.currentSectionId,
          },
        })
        .from(examResults)
        .innerJoin(students, eq(students.id, examResults.studentId))
        .where(eq(examResults.examId, input.examId));

      const filtered = rows.filter(
        (r) =>
          r.result.subjectsFailed > 2 || Number(r.result.percentage) < 50,
      );
      if (filtered.length === 0) return [];

      const sectionIds = Array.from(
        new Set(
          filtered
            .map((r) => r.student.sectionId)
            .filter(Boolean) as string[],
        ),
      );
      const classIds = Array.from(
        new Set(
          filtered
            .map((r) => r.student.classId)
            .filter(Boolean) as string[],
        ),
      );
      const sectionRows = sectionIds.length
        ? await ctx.db
            .select()
            .from(sections)
            .where(inArray(sections.id, sectionIds))
        : [];
      const classRows = classIds.length
        ? await ctx.db
            .select()
            .from(classes)
            .where(inArray(classes.id, classIds))
        : [];
      const sectionMap = new Map(sectionRows.map((s) => [s.id, s.name]));
      const classMap = new Map(classRows.map((c) => [c.id, c.name]));

      // Primary guardian phone for the "Notify guardian" button.
      const studentIds = filtered.map((r) => r.student.id);
      const guardianLinks = studentIds.length
        ? await ctx.db
            .select({
              link: studentGuardians,
              guardian: guardians,
            })
            .from(studentGuardians)
            .innerJoin(guardians, eq(guardians.id, studentGuardians.guardianId))
            .where(inArray(studentGuardians.studentId, studentIds))
        : [];
      const guardianByStudent = new Map<string, string>();
      for (const g of guardianLinks) {
        const cur = guardianByStudent.get(g.link.studentId);
        if (!cur || g.guardian.isPrimaryContact) {
          guardianByStudent.set(g.link.studentId, g.guardian.phonePrimary);
        }
      }

      return filtered
        .sort(
          (a, b) =>
            Number(a.result.percentage) - Number(b.result.percentage),
        )
        .map((r) => ({
          studentId: r.student.id,
          firstName: r.student.firstName,
          lastName: r.student.lastName,
          className: r.student.classId
            ? classMap.get(r.student.classId) ?? null
            : null,
          sectionName: r.student.sectionId
            ? sectionMap.get(r.student.sectionId) ?? null
            : null,
          subjectsFailed: r.result.subjectsFailed,
          percentage: Number(r.result.percentage),
          guardianPhone: guardianByStudent.get(r.student.id) ?? null,
        }));
    }),

  getSectionResults: tenantProcedure
    .input(
      z.object({
        examId: z.string().min(1),
        sectionId: z.string().min(1),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_exams");
      const found = await getExamInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.examId,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });
      const rows = await ctx.db
        .select({
          result: examResults,
          student: {
            id: students.id,
            firstName: students.firstName,
            lastName: students.lastName,
            rollNumber: students.rollNumber,
            grNumber: students.grNumber,
            sectionId: students.currentSectionId,
          },
        })
        .from(examResults)
        .innerJoin(students, eq(students.id, examResults.studentId))
        .where(
          and(
            eq(examResults.examId, input.examId),
            eq(students.currentSectionId, input.sectionId),
          ),
        )
        .orderBy(
          asc(examResults.positionInSection),
          asc(students.rollNumber),
        );
      return rows;
    }),
});
