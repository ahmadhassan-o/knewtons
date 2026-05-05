// Marks router. Reads return the entry grid; writes flow through
// enterMark / bulkEnterMarks. The router refuses writes once an exam
// is published — corrections must go through unpublishResults first.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, asc, eq, inArray } from "drizzle-orm";
import { router, tenantProcedure } from "../trpc";
import { branches } from "@/db/schema/branches";
import { classes, sections } from "@/db/schema/classes";
import { students } from "@/db/schema/people";
import {
  exams,
  examSubjects,
  studentMarks,
  examResults,
  subjects,
} from "@/db/schema/exams";
import { requirePermission, type Role } from "@/lib/permissions";
import { logAction } from "@/lib/audit";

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
