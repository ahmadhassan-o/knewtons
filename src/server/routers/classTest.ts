// Class-test router. Smaller, more frequent assessments than the formal
// /exams entity — weekly tests, monthly tests, surprise quizzes. They
// do NOT publish result cards or move through the exam status workflow;
// once marks are recorded the optional notify-parents toggle fans out
// SMS / WhatsApp to each student's primary guardian.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, gte, inArray, isNull, lte } from "drizzle-orm";
import { router, tenantProcedure } from "../trpc";
import { branches } from "@/db/schema/branches";
import { classes, sections } from "@/db/schema/classes";
import { students } from "@/db/schema/people";
import {
  classTests,
  classTestSubjects,
  classTestResults,
} from "@/db/schema/class-tests";
import { academicTerms } from "@/db/schema/academic-terms";
import { subjects } from "@/db/schema/exams";
import { requirePermission, type Role } from "@/lib/permissions";
import { logAction } from "@/lib/audit";
import { fireClassTestNotifications } from "@/lib/class-test-trigger";

const subjectInputSchema = z.object({
  subjectId: z.string().min(1).nullable().optional(),
  subjectName: z.string().trim().min(1).max(80),
  maxMarks: z.number().int().min(1).max(1000),
  displayOrder: z.number().int().min(0).optional(),
});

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

async function getTestInTenant(
  database: typeof import("@/db").db,
  institutionId: string,
  testId: string,
) {
  const [row] = await database
    .select({ test: classTests, branch: branches })
    .from(classTests)
    .innerJoin(branches, eq(branches.id, classTests.branchId))
    .where(
      and(
        eq(classTests.id, testId),
        eq(branches.institutionId, institutionId),
        isNull(classTests.deletedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}

export const classTestRouter = router({
  list: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        classId: z.string().min(1).optional(),
        sectionId: z.string().min(1).optional(),
        monthFrom: z.coerce.date().nullable().optional(),
        monthTo: z.coerce.date().nullable().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(
        ctx.currentMembership.role as Role,
        "manage_students",
      );
      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );

      const conds = [
        eq(classTests.branchId, input.branchId),
        isNull(classTests.deletedAt),
      ];
      if (input.classId) conds.push(eq(classTests.classId, input.classId));
      if (input.sectionId)
        conds.push(eq(classTests.sectionId, input.sectionId));
      if (input.monthFrom)
        conds.push(
          gte(classTests.testDate, input.monthFrom.toISOString().slice(0, 10)),
        );
      if (input.monthTo)
        conds.push(
          lte(classTests.testDate, input.monthTo.toISOString().slice(0, 10)),
        );

      const testRows = await ctx.db
        .select({
          test: classTests,
          class: classes,
          section: sections,
        })
        .from(classTests)
        .innerJoin(classes, eq(classes.id, classTests.classId))
        .leftJoin(sections, eq(sections.id, classTests.sectionId))
        .where(and(...conds))
        .orderBy(desc(classTests.testDate), desc(classTests.createdAt));
      if (testRows.length === 0) return [];

      const testIds = testRows.map((r) => r.test.id);
      const subjectRows = await ctx.db
        .select()
        .from(classTestSubjects)
        .where(inArray(classTestSubjects.classTestId, testIds))
        .orderBy(asc(classTestSubjects.displayOrder));

      const subjectsByTest = new Map<string, typeof subjectRows>();
      for (const s of subjectRows) {
        const arr = subjectsByTest.get(s.classTestId) ?? [];
        arr.push(s);
        subjectsByTest.set(s.classTestId, arr);
      }

      // Count of students with at least one result row per test, so the
      // list can show "X of Y students recorded".
      const resultCounts = await ctx.db
        .select({
          classTestId: classTestResults.classTestId,
          studentId: classTestResults.studentId,
        })
        .from(classTestResults)
        .where(inArray(classTestResults.classTestId, testIds));
      const studentsByTest = new Map<string, Set<string>>();
      for (const r of resultCounts) {
        const set = studentsByTest.get(r.classTestId) ?? new Set<string>();
        set.add(r.studentId);
        studentsByTest.set(r.classTestId, set);
      }

      // Roster size per (class, section) pair — for "Y students" denominator.
      const classIds = Array.from(
        new Set(testRows.map((r) => r.test.classId)),
      );
      const sectionIdsFromTests = testRows
        .map((r) => r.test.sectionId)
        .filter(Boolean) as string[];
      const studentRows = classIds.length
        ? await ctx.db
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
            )
        : [];

      function rosterFor(
        classId: string,
        sectionId: string | null,
      ): number {
        let count = 0;
        for (const s of studentRows) {
          if (s.classId !== classId) continue;
          if (sectionId && s.sectionId !== sectionId) continue;
          count += 1;
        }
        return count;
      }

      void sectionIdsFromTests; // kept for future filter optimisations
      return testRows.map((r) => ({
        test: r.test,
        class: r.class,
        section: r.section,
        subjects: subjectsByTest.get(r.test.id) ?? [],
        recordedStudents: studentsByTest.get(r.test.id)?.size ?? 0,
        totalStudents: rosterFor(r.test.classId, r.test.sectionId),
      }));
    }),

  byId: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      requirePermission(
        ctx.currentMembership.role as Role,
        "manage_students",
      );
      const found = await getTestInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      const [klass] = await ctx.db
        .select()
        .from(classes)
        .where(eq(classes.id, found.test.classId))
        .limit(1);
      const sectionRow = found.test.sectionId
        ? (
            await ctx.db
              .select()
              .from(sections)
              .where(eq(sections.id, found.test.sectionId))
              .limit(1)
          )[0] ?? null
        : null;

      const subjectRows = await ctx.db
        .select()
        .from(classTestSubjects)
        .where(eq(classTestSubjects.classTestId, found.test.id))
        .orderBy(asc(classTestSubjects.displayOrder));

      const resultRows = await ctx.db
        .select()
        .from(classTestResults)
        .where(eq(classTestResults.classTestId, found.test.id));

      // Class + section roster — alive, enrolled students only.
      const rosterConds = [
        eq(students.currentClassId, found.test.classId),
        eq(students.admissionStatus, "enrolled"),
        isNull(students.deletedAt),
      ];
      if (found.test.sectionId)
        rosterConds.push(eq(students.currentSectionId, found.test.sectionId));
      const roster = await ctx.db
        .select()
        .from(students)
        .where(and(...rosterConds))
        .orderBy(asc(students.rollNumber), asc(students.firstName));

      return {
        test: found.test,
        class: klass ?? null,
        section: sectionRow,
        subjects: subjectRows,
        results: resultRows,
        roster,
      };
    }),

  create: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        classId: z.string().min(1),
        sectionId: z.string().min(1).nullable().optional(),
        academicTermId: z.string().min(1).nullable().optional(),
        name: z.string().trim().min(1).max(120),
        testDate: z.coerce.date(),
        subjects: z.array(subjectInputSchema).min(1).max(20),
        notifyParents: z.boolean().default(false),
        notes: z.string().trim().max(500).nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(
        ctx.currentMembership.role as Role,
        "manage_students",
      );
      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );

      // Verify class belongs to this branch.
      const [klass] = await ctx.db
        .select({ id: classes.id })
        .from(classes)
        .where(
          and(
            eq(classes.id, input.classId),
            eq(classes.branchId, input.branchId),
          ),
        )
        .limit(1);
      if (!klass)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Class does not belong to this branch.",
        });

      // If a section is provided, verify it sits under the chosen class.
      if (input.sectionId) {
        const [sec] = await ctx.db
          .select({ id: sections.id })
          .from(sections)
          .where(
            and(
              eq(sections.id, input.sectionId),
              eq(sections.classId, input.classId),
            ),
          )
          .limit(1);
        if (!sec)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Section does not belong to this class.",
          });
      }

      // If any subjectIds are referenced, confirm they belong to this
      // institution. Free-text rows (subjectId === null/undefined) pass
      // through untouched.
      const subjectIds = input.subjects
        .map((s) => s.subjectId)
        .filter((id): id is string => !!id);
      if (subjectIds.length > 0) {
        const owned = await ctx.db
          .select({ id: subjects.id })
          .from(subjects)
          .where(
            and(
              inArray(subjects.id, subjectIds),
              eq(subjects.institutionId, ctx.currentInstitution.id),
            ),
          );
        if (owned.length !== new Set(subjectIds).size) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "One or more subjects don't belong to this institution.",
          });
        }
      }

      // Validate the academic term belongs to this branch if supplied;
      // when omitted, fall back to the latest active term so test
      // rollup gets the right scope automatically.
      let resolvedTermId: string | null = input.academicTermId ?? null;
      if (resolvedTermId) {
        const [termRow] = await ctx.db
          .select({ id: academicTerms.id })
          .from(academicTerms)
          .where(
            and(
              eq(academicTerms.id, resolvedTermId),
              eq(academicTerms.branchId, input.branchId),
              isNull(academicTerms.deletedAt),
            ),
          )
          .limit(1);
        if (!termRow)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Academic term doesn't belong to this branch.",
          });
      } else {
        const fallback = await ctx.db
          .select({ id: academicTerms.id })
          .from(academicTerms)
          .where(
            and(
              eq(academicTerms.branchId, input.branchId),
              eq(academicTerms.isActive, true),
              isNull(academicTerms.deletedAt),
            ),
          )
          .orderBy(desc(academicTerms.displayOrder))
          .limit(1);
        if (fallback[0]) resolvedTermId = fallback[0].id;
      }

      const totalMarks = input.subjects.reduce(
        (acc, s) => acc + s.maxMarks,
        0,
      );

      const result = await ctx.db.transaction(async (tx) => {
        const [created] = await tx
          .insert(classTests)
          .values({
            branchId: input.branchId,
            classId: input.classId,
            sectionId: input.sectionId ?? null,
            academicTermId: resolvedTermId,
            name: input.name,
            testDate: input.testDate.toISOString().slice(0, 10),
            totalMarks,
            notifyParents: input.notifyParents,
            notes: input.notes ?? null,
            createdByUserId: ctx.user.id,
          })
          .returning();
        if (!created) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

        const inserts = input.subjects.map((s, idx) => ({
          classTestId: created.id,
          subjectId: s.subjectId ?? null,
          subjectName: s.subjectName,
          maxMarks: s.maxMarks,
          displayOrder: s.displayOrder ?? idx,
        }));
        const insertedSubjects = await tx
          .insert(classTestSubjects)
          .values(inserts)
          .returning();
        return { created, insertedSubjects };
      });

      await logAction({
        ctx,
        action: "class_test.created",
        entityType: "class_test",
        entityId: result.created.id,
        entityLabel: result.created.name,
        branchId: input.branchId,
        details: {
          classId: input.classId,
          sectionId: input.sectionId ?? null,
          subjectCount: input.subjects.length,
          notifyParents: input.notifyParents,
        },
      });

      return { test: result.created, subjects: result.insertedSubjects };
    }),

  recordResults: tenantProcedure
    .input(
      z.object({
        classTestId: z.string().min(1),
        results: z
          .array(
            z.object({
              studentId: z.string().min(1),
              subjectResults: z
                .array(
                  z.object({
                    classTestSubjectId: z.string().min(1),
                    marksObtained: z
                      .number()
                      .min(0)
                      .max(1000)
                      .nullable()
                      .optional(),
                    isAbsent: z.boolean().default(false),
                    remarks: z
                      .string()
                      .trim()
                      .max(200)
                      .nullable()
                      .optional(),
                  }),
                )
                .min(1),
            }),
          )
          .min(1),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(
        ctx.currentMembership.role as Role,
        "manage_students",
      );
      const found = await getTestInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.classTestId,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      // Validate every classTestSubjectId belongs to this test.
      const ownedSubjectRows = await ctx.db
        .select({ id: classTestSubjects.id, maxMarks: classTestSubjects.maxMarks })
        .from(classTestSubjects)
        .where(eq(classTestSubjects.classTestId, input.classTestId));
      const ownedSubjectIds = new Set(ownedSubjectRows.map((r) => r.id));
      const subjectMaxById = new Map(
        ownedSubjectRows.map((r) => [r.id, r.maxMarks]),
      );
      for (const r of input.results) {
        for (const sr of r.subjectResults) {
          if (!ownedSubjectIds.has(sr.classTestSubjectId)) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "Subject mismatch — belongs to a different test.",
            });
          }
          const max = subjectMaxById.get(sr.classTestSubjectId);
          if (
            sr.marksObtained !== null &&
            sr.marksObtained !== undefined &&
            max !== undefined &&
            sr.marksObtained > max
          ) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: `Marks ${sr.marksObtained} exceed max ${max}.`,
            });
          }
        }
      }

      // Validate every studentId belongs to this branch + alive.
      const studentIds = Array.from(new Set(input.results.map((r) => r.studentId)));
      const ownedStudents = await ctx.db
        .select({ id: students.id })
        .from(students)
        .where(
          and(
            inArray(students.id, studentIds),
            eq(students.branchId, found.test.branchId),
            isNull(students.deletedAt),
          ),
        );
      if (ownedStudents.length !== studentIds.length) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "One or more students don't belong to this branch.",
        });
      }

      // Bulk upsert all results in a transaction.
      await ctx.db.transaction(async (tx) => {
        for (const r of input.results) {
          for (const sr of r.subjectResults) {
            const [existing] = await tx
              .select({ id: classTestResults.id })
              .from(classTestResults)
              .where(
                and(
                  eq(
                    classTestResults.classTestSubjectId,
                    sr.classTestSubjectId,
                  ),
                  eq(classTestResults.studentId, r.studentId),
                ),
              )
              .limit(1);
            const values = {
              classTestId: input.classTestId,
              classTestSubjectId: sr.classTestSubjectId,
              studentId: r.studentId,
              marksObtained:
                sr.marksObtained !== null && sr.marksObtained !== undefined
                  ? sr.marksObtained.toFixed(2)
                  : null,
              isAbsent: sr.isAbsent,
              remarks: sr.remarks ?? null,
              updatedAt: new Date(),
            };
            if (existing) {
              await tx
                .update(classTestResults)
                .set(values)
                .where(eq(classTestResults.id, existing.id));
            } else {
              await tx.insert(classTestResults).values(values);
            }
          }
        }
        // Touch the parent test's updatedAt so "last saved" reflects.
        await tx
          .update(classTests)
          .set({ updatedAt: new Date() })
          .where(eq(classTests.id, input.classTestId));
      });

      await logAction({
        ctx,
        action: "class_test.results_recorded",
        entityType: "class_test",
        entityId: input.classTestId,
        entityLabel: found.test.name,
        branchId: found.test.branchId,
        details: { studentCount: studentIds.length },
      });

      // Parent fanout — runs only when the test was created with the
      // notify_parents flag. Failures inside the helper are swallowed
      // so a comms hiccup never undoes the save.
      let notifications: {
        attempted: number;
        sent: number;
        failed: number;
      } = { attempted: 0, sent: 0, failed: 0 };
      if (found.test.notifyParents) {
        notifications = await fireClassTestNotifications({
          db: ctx.db,
          institutionId: ctx.currentInstitution.id,
          branchId: found.test.branchId,
          classTestId: input.classTestId,
          studentIds,
        });
        if (notifications.attempted > 0) {
          await logAction({
            ctx,
            action: "communication.bulk_sent_class_test",
            entityType: "class_test",
            entityId: input.classTestId,
            entityLabel: found.test.name,
            branchId: found.test.branchId,
            details: notifications,
          });
        }
      }

      return { ok: true, notifications };
    }),

  delete: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(
        ctx.currentMembership.role as Role,
        "manage_students",
      );
      const found = await getTestInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      await ctx.db
        .update(classTests)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(eq(classTests.id, input.id));

      await logAction({
        ctx,
        action: "class_test.deleted",
        entityType: "class_test",
        entityId: input.id,
        entityLabel: found.test.name,
        branchId: found.test.branchId,
      });

      return { ok: true };
    }),

  studentMonthlyAverages: tenantProcedure
    .input(
      z.object({
        studentId: z.string().min(1),
        monthFrom: z.coerce.date(),
        monthTo: z.coerce.date(),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(
        ctx.currentMembership.role as Role,
        "view_students",
      );

      // Tenant scope: confirm the student belongs to this institution.
      const [studentRow] = await ctx.db
        .select({ id: students.id, branchId: students.branchId })
        .from(students)
        .innerJoin(branches, eq(branches.id, students.branchId))
        .where(
          and(
            eq(students.id, input.studentId),
            eq(branches.institutionId, ctx.currentInstitution.id),
          ),
        )
        .limit(1);
      if (!studentRow) throw new TRPCError({ code: "NOT_FOUND" });

      const from = input.monthFrom.toISOString().slice(0, 10);
      const to = input.monthTo.toISOString().slice(0, 10);

      const rows = await ctx.db
        .select({
          result: classTestResults,
          subject: classTestSubjects,
          test: classTests,
        })
        .from(classTestResults)
        .innerJoin(
          classTestSubjects,
          eq(classTestSubjects.id, classTestResults.classTestSubjectId),
        )
        .innerJoin(classTests, eq(classTests.id, classTestResults.classTestId))
        .where(
          and(
            eq(classTestResults.studentId, input.studentId),
            isNull(classTests.deletedAt),
            gte(classTests.testDate, from),
            lte(classTests.testDate, to),
          ),
        )
        .orderBy(desc(classTests.testDate));

      // Group by subjectName (since subjectId may be null for free-text rows).
      type Detail = {
        testName: string;
        testDate: string;
        marksObtained: number | null;
        maxMarks: number;
        isAbsent: boolean;
      };
      const bySubject = new Map<
        string,
        { totalPct: number; counted: number; marks: Detail[] }
      >();
      for (const r of rows) {
        const key = r.subject.subjectName;
        const entry = bySubject.get(key) ?? {
          totalPct: 0,
          counted: 0,
          marks: [] as Detail[],
        };
        const marks =
          r.result.marksObtained !== null
            ? Number(r.result.marksObtained)
            : null;
        // Absent rows are excluded from the average — counting them as
        // 0 would unfairly tank a sick student's monthly score.
        if (!r.result.isAbsent && marks !== null && r.subject.maxMarks > 0) {
          entry.totalPct += (marks / r.subject.maxMarks) * 100;
          entry.counted += 1;
        }
        entry.marks.push({
          testName: r.test.name,
          testDate: r.test.testDate,
          marksObtained: marks,
          maxMarks: r.subject.maxMarks,
          isAbsent: r.result.isAbsent,
        });
        bySubject.set(key, entry);
      }

      return Array.from(bySubject.entries()).map(([subjectName, v]) => ({
        subjectName,
        totalTests: v.marks.length,
        averagePercent: v.counted > 0 ? v.totalPct / v.counted : null,
        marks: v.marks,
      }));
    }),
});
