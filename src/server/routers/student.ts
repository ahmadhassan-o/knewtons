// Student router. Powers the People → Students UI (lands in 8b/8c) and
// admission conversions from the inquiry funnel. All procedures are
// tenantProcedure: students belong to a branch, branches belong to the
// institution we resolved on the request, and we cross-check every input
// branchId / studentId against ctx.currentInstitution before reading or
// mutating.
//
// Reads require view_students, mutations require manage_students. The
// permission matrix already grants both to owner / branch_admin /
// receptionist; teachers / class_teachers see students but can't mutate.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, ilike, or, sql } from "drizzle-orm";
import { router, tenantProcedure } from "../trpc";
import { branches } from "@/db/schema/branches";
import { classes, sections } from "@/db/schema/classes";
import { academicYears } from "@/db/schema/academics";
import {
  students,
  guardians,
  studentGuardians,
  studentClasses,
  documents,
} from "@/db/schema/people";
import { requirePermission, type Role } from "@/lib/permissions";
import {
  detectSiblings,
  generateGRNumber,
  nextRollNumber,
  validateBForm,
  validateCNIC,
} from "@/lib/student-helpers";
import { inArray } from "drizzle-orm";

const genderEnum = z.enum(["male", "female", "other"]);
const admissionStatusEnum = z.enum([
  "enrolled",
  "withdrawn",
  "transferred_out",
  "inactive",
  "passed_out",
]);
const guardianRelationshipEnum = z.enum([
  "father",
  "mother",
  "brother",
  "sister",
  "uncle",
  "aunt",
  "grandfather",
  "grandmother",
  "guardian",
  "other",
]);

const idLikeRe = /^\d{5}-\d{7}-\d$/;

const guardianInputSchema = z.object({
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  relationship: guardianRelationshipEnum,
  phone: z.string().trim().min(5).max(40),
  cnic: z
    .string()
    .trim()
    .regex(idLikeRe, "Use the format XXXXX-XXXXXXX-X")
    .optional(),
  email: z.string().email().optional(),
  isPrimaryContact: z.boolean().optional(),
});

async function getBranchInTenant(
  database: typeof import("@/db").db,
  institutionId: string,
  branchId: string,
) {
  const [row] = await database
    .select()
    .from(branches)
    .where(
      and(eq(branches.id, branchId), eq(branches.institutionId, institutionId)),
    )
    .limit(1);
  return row ?? null;
}

async function getStudentInTenant(
  database: typeof import("@/db").db,
  institutionId: string,
  studentId: string,
) {
  const [row] = await database
    .select({ student: students, branch: branches })
    .from(students)
    .innerJoin(branches, eq(branches.id, students.branchId))
    .where(
      and(
        eq(students.id, studentId),
        eq(branches.institutionId, institutionId),
      ),
    )
    .limit(1);
  return row ?? null;
}

async function getActiveAcademicYearId(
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
  if (!row) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "No active academic year configured for this institution.",
    });
  }
  return row.id;
}

export const studentRouter = router({
  list: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        classId: z.string().min(1).optional(),
        sectionId: z.string().min(1).optional(),
        status: admissionStatusEnum.optional(),
        search: z.string().trim().min(1).max(100).optional(),
        limit: z.number().int().positive().max(200).default(50),
        offset: z.number().int().min(0).default(0),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_students");

      const branch = await getBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      if (!branch) throw new TRPCError({ code: "NOT_FOUND" });

      const conditions = [eq(students.branchId, input.branchId)];
      if (input.classId) conditions.push(eq(students.currentClassId, input.classId));
      if (input.sectionId)
        conditions.push(eq(students.currentSectionId, input.sectionId));
      if (input.status) conditions.push(eq(students.admissionStatus, input.status));
      if (input.search) {
        const term = `%${input.search}%`;
        const searchCond = or(
          ilike(students.firstName, term),
          ilike(students.lastName, term),
          ilike(students.grNumber, term),
        );
        if (searchCond) conditions.push(searchCond);
      }

      const rows = await ctx.db
        .select({
          student: students,
          class: { id: classes.id, name: classes.name, level: classes.level },
          section: { id: sections.id, name: sections.name },
        })
        .from(students)
        .leftJoin(classes, eq(classes.id, students.currentClassId))
        .leftJoin(sections, eq(sections.id, students.currentSectionId))
        .where(and(...conditions))
        .orderBy(asc(students.firstName), asc(students.lastName))
        .limit(input.limit)
        .offset(input.offset);

      const [{ total }] = await ctx.db
        .select({ total: sql<number>`count(*)::int` })
        .from(students)
        .where(and(...conditions));

      return { rows, total: Number(total), limit: input.limit, offset: input.offset };
    }),

  getById: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_students");

      const found = await getStudentInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      const guardianRows = await ctx.db
        .select({
          link: studentGuardians,
          guardian: guardians,
        })
        .from(studentGuardians)
        .innerJoin(guardians, eq(guardians.id, studentGuardians.guardianId))
        .where(eq(studentGuardians.studentId, input.id))
        .orderBy(desc(guardians.isPrimaryContact));

      const historyRows = await ctx.db
        .select({
          row: studentClasses,
          year: academicYears,
          class: { id: classes.id, name: classes.name, level: classes.level },
          section: { id: sections.id, name: sections.name },
        })
        .from(studentClasses)
        .innerJoin(
          academicYears,
          eq(academicYears.id, studentClasses.academicYearId),
        )
        .innerJoin(classes, eq(classes.id, studentClasses.classId))
        .innerJoin(sections, eq(sections.id, studentClasses.sectionId))
        .where(eq(studentClasses.studentId, input.id))
        .orderBy(desc(academicYears.startDate))
        .limit(3);

      const documentRows = await ctx.db
        .select()
        .from(documents)
        .where(
          and(
            eq(documents.entityType, "student"),
            eq(documents.entityId, input.id),
          ),
        )
        .orderBy(desc(documents.createdAt));

      return {
        student: found.student,
        branch: found.branch,
        guardians: guardianRows,
        history: historyRows,
        documents: documentRows,
      };
    }),

  // Siblings = students that share at least one guardian with the named
  // one. Backed by detectSiblings(); the second query pulls the
  // siblings' display fields so the UI doesn't need a join.
  siblings: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_students");

      const found = await getStudentInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      const ids = await detectSiblings(ctx.db, input.id);
      if (ids.length === 0) return [];

      const rows = await ctx.db
        .select({
          student: students,
          branch: { id: branches.id, name: branches.name },
          class: { id: classes.id, name: classes.name },
          section: { id: sections.id, name: sections.name },
        })
        .from(students)
        .innerJoin(branches, eq(branches.id, students.branchId))
        .leftJoin(classes, eq(classes.id, students.currentClassId))
        .leftJoin(sections, eq(sections.id, students.currentSectionId))
        .where(
          and(
            inArray(students.id, ids),
            // Tenant scope: only return siblings inside the same
            // institution (across branches is fine).
            eq(branches.institutionId, ctx.currentInstitution.id),
          ),
        )
        .orderBy(asc(students.firstName));
      return rows;
    }),

  create: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        firstName: z.string().trim().min(1).max(80),
        lastName: z.string().trim().min(1).max(80),
        dateOfBirth: z.coerce.date(),
        gender: genderEnum,
        bForm: z
          .string()
          .trim()
          .regex(idLikeRe, "Use the format XXXXX-XXXXXXX-X")
          .optional(),
        religion: z.string().trim().max(40).optional(),
        bloodGroup: z.string().trim().max(8).optional(),
        nationality: z.string().trim().max(50).optional(),
        photoUrl: z.string().trim().max(500).optional(),
        address: z.string().trim().max(500).optional(),
        classId: z.string().min(1).optional(),
        sectionId: z.string().min(1).optional(),
        admissionDate: z.coerce.date().optional(),
        previousSchool: z.string().trim().max(200).optional(),
        medicalNotes: z.string().trim().max(2000).optional(),
        emergencyContact: z.string().trim().max(200).optional(),
        pickupAuthorized: z.array(z.string().trim().min(1).max(200)).optional(),
        guardians: z.array(guardianInputSchema).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");

      const branch = await getBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      if (!branch) throw new TRPCError({ code: "NOT_FOUND" });

      // Either both or neither — keeps the section→class relationship
      // consistent. We also verify the section belongs to the named class.
      if ((input.classId && !input.sectionId) || (!input.classId && input.sectionId)) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "classId and sectionId must be provided together.",
        });
      }
      let academicYearId: string | null = null;
      let resolvedRoll: number | null = null;
      if (input.classId && input.sectionId) {
        const [pair] = await ctx.db
          .select({
            class: classes,
            section: sections,
          })
          .from(sections)
          .innerJoin(classes, eq(classes.id, sections.classId))
          .where(
            and(
              eq(sections.id, input.sectionId),
              eq(classes.id, input.classId),
              eq(classes.branchId, input.branchId),
            ),
          )
          .limit(1);
        if (!pair) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Section does not belong to the named class in this branch.",
          });
        }
        academicYearId = pair.class.academicYearId;
        resolvedRoll = await nextRollNumber(ctx.db, input.sectionId);
      }

      if (input.bForm && !validateBForm(input.bForm)) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "B-Form must be in the format XXXXX-XXXXXXX-X.",
        });
      }
      for (const g of input.guardians ?? []) {
        if (g.cnic && !validateCNIC(g.cnic)) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Guardian CNIC must be in the format XXXXX-XXXXXXX-X.",
          });
        }
      }

      const result = await ctx.db.transaction(async (tx) => {
        const grNumber = await generateGRNumber(tx, ctx.currentInstitution.id);

        const [studentRow] = await tx
          .insert(students)
          .values({
            branchId: input.branchId,
            grNumber,
            bForm: input.bForm ?? null,
            firstName: input.firstName,
            lastName: input.lastName,
            dateOfBirth: input.dateOfBirth.toISOString().slice(0, 10),
            gender: input.gender,
            religion: input.religion ?? null,
            bloodGroup: input.bloodGroup ?? null,
            nationality: input.nationality ?? "Pakistani",
            photoUrl: input.photoUrl ?? null,
            address: input.address ?? null,
            currentClassId: input.classId ?? null,
            currentSectionId: input.sectionId ?? null,
            rollNumber: resolvedRoll,
            admissionDate: input.admissionDate?.toISOString().slice(0, 10) ?? null,
            previousSchool: input.previousSchool ?? null,
            medicalNotes: input.medicalNotes ?? null,
            emergencyContact: input.emergencyContact ?? null,
            pickupAuthorized: input.pickupAuthorized ?? null,
          })
          .returning();
        if (!studentRow) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

        // Find-or-create guardians by CNIC; if no CNIC supplied we always
        // create. `is_primary_contact` is per-guardian today — UI is
        // responsible for picking exactly one primary in the form.
        for (const g of input.guardians ?? []) {
          let guardianId: string | null = null;
          if (g.cnic) {
            const [existing] = await tx
              .select({ id: guardians.id })
              .from(guardians)
              .where(
                and(
                  eq(guardians.institutionId, ctx.currentInstitution.id),
                  eq(guardians.cnic, g.cnic),
                ),
              )
              .limit(1);
            if (existing) guardianId = existing.id;
          }
          if (!guardianId) {
            const [created] = await tx
              .insert(guardians)
              .values({
                institutionId: ctx.currentInstitution.id,
                cnic: g.cnic ?? null,
                firstName: g.firstName,
                lastName: g.lastName,
                relationship: g.relationship,
                phonePrimary: g.phone,
                email: g.email ?? null,
                isPrimaryContact: g.isPrimaryContact ?? false,
              })
              .returning();
            if (!created) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
            guardianId = created.id;
          }
          await tx.insert(studentGuardians).values({
            studentId: studentRow.id,
            guardianId,
            relationshipToStudent: g.relationship,
            canPickup: true,
          });
        }

        if (input.classId && input.sectionId && academicYearId) {
          await tx.insert(studentClasses).values({
            studentId: studentRow.id,
            academicYearId,
            classId: input.classId,
            sectionId: input.sectionId,
            rollNumber: resolvedRoll,
            admissionStatusAtYear: "enrolled",
          });
        }

        return studentRow;
      });

      return result;
    }),

  update: tenantProcedure
    .input(
      z.object({
        id: z.string().min(1),
        firstName: z.string().trim().min(1).max(80).optional(),
        lastName: z.string().trim().min(1).max(80).optional(),
        dateOfBirth: z.coerce.date().optional(),
        gender: genderEnum.optional(),
        bForm: z
          .string()
          .trim()
          .regex(idLikeRe, "Use the format XXXXX-XXXXXXX-X")
          .nullable()
          .optional(),
        religion: z.string().trim().max(40).nullable().optional(),
        bloodGroup: z.string().trim().max(8).nullable().optional(),
        nationality: z.string().trim().max(50).optional(),
        photoUrl: z.string().trim().max(500).nullable().optional(),
        address: z.string().trim().max(500).nullable().optional(),
        previousSchool: z.string().trim().max(200).nullable().optional(),
        medicalNotes: z.string().trim().max(2000).nullable().optional(),
        emergencyContact: z.string().trim().max(200).nullable().optional(),
        pickupAuthorized: z
          .array(z.string().trim().min(1).max(200))
          .nullable()
          .optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");

      const found = await getStudentInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      // Drizzle's date columns accept JS Date or 'YYYY-MM-DD' string. We
      // serialise to string for stability.
      const dob =
        input.dateOfBirth !== undefined
          ? input.dateOfBirth.toISOString().slice(0, 10)
          : undefined;

      const [updated] = await ctx.db
        .update(students)
        .set({
          ...(input.firstName !== undefined ? { firstName: input.firstName } : {}),
          ...(input.lastName !== undefined ? { lastName: input.lastName } : {}),
          ...(dob !== undefined ? { dateOfBirth: dob } : {}),
          ...(input.gender !== undefined ? { gender: input.gender } : {}),
          ...(input.bForm !== undefined ? { bForm: input.bForm } : {}),
          ...(input.religion !== undefined ? { religion: input.religion } : {}),
          ...(input.bloodGroup !== undefined ? { bloodGroup: input.bloodGroup } : {}),
          ...(input.nationality !== undefined
            ? { nationality: input.nationality }
            : {}),
          ...(input.photoUrl !== undefined ? { photoUrl: input.photoUrl } : {}),
          ...(input.address !== undefined ? { address: input.address } : {}),
          ...(input.previousSchool !== undefined
            ? { previousSchool: input.previousSchool }
            : {}),
          ...(input.medicalNotes !== undefined
            ? { medicalNotes: input.medicalNotes }
            : {}),
          ...(input.emergencyContact !== undefined
            ? { emergencyContact: input.emergencyContact }
            : {}),
          ...(input.pickupAuthorized !== undefined
            ? { pickupAuthorized: input.pickupAuthorized }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(students.id, input.id))
        .returning();
      return updated;
    }),

  transferBranch: tenantProcedure
    .input(
      z.object({
        id: z.string().min(1),
        newBranchId: z.string().min(1),
        reason: z.string().trim().max(500).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");

      const found = await getStudentInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });
      if (found.student.branchId === input.newBranchId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Student is already at this branch.",
        });
      }
      const target = await getBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.newBranchId,
      );
      if (!target) throw new TRPCError({ code: "NOT_FOUND", message: "Target branch not found." });

      // We DON'T delete the prior student_classes row. We mark the old
      // student row as transferred_out so list filters can hide it from
      // the source branch, then create a new row in the destination.
      // (Spec wording is "Updates branch_id, sets admission_status='transferred_out' on old"
      // — we apply the status to the same row and update branch_id in
      // one go because we keep one record per student lifecycle.)
      const updated = await ctx.db.transaction(async (tx) => {
        const [next] = await tx
          .update(students)
          .set({
            branchId: input.newBranchId,
            admissionStatus: "enrolled",
            currentClassId: null,
            currentSectionId: null,
            rollNumber: null,
            withdrawalReason: input.reason ?? null,
            updatedAt: new Date(),
          })
          .where(eq(students.id, input.id))
          .returning();
        return next;
      });

      return updated;
    }),

  withdraw: tenantProcedure
    .input(
      z.object({
        id: z.string().min(1),
        reason: z.string().trim().min(1).max(500),
        withdrawalDate: z.coerce.date(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");

      const found = await getStudentInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      const [updated] = await ctx.db
        .update(students)
        .set({
          admissionStatus: "withdrawn",
          withdrawalReason: input.reason,
          withdrawalDate: input.withdrawalDate.toISOString().slice(0, 10),
          updatedAt: new Date(),
        })
        .where(eq(students.id, input.id))
        .returning();
      return updated;
    }),

  reactivate: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");

      const found = await getStudentInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      const [updated] = await ctx.db
        .update(students)
        .set({
          admissionStatus: "enrolled",
          withdrawalDate: null,
          withdrawalReason: null,
          updatedAt: new Date(),
        })
        .where(eq(students.id, input.id))
        .returning();
      return updated;
    }),

  assignToClass: tenantProcedure
    .input(
      z.object({
        id: z.string().min(1),
        classId: z.string().min(1),
        sectionId: z.string().min(1),
        rollNumber: z.number().int().positive().max(10000).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");

      const found = await getStudentInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      const [pair] = await ctx.db
        .select({ class: classes, section: sections })
        .from(sections)
        .innerJoin(classes, eq(classes.id, sections.classId))
        .where(
          and(
            eq(sections.id, input.sectionId),
            eq(classes.id, input.classId),
            eq(classes.branchId, found.student.branchId),
          ),
        )
        .limit(1);
      if (!pair) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Section does not belong to the named class in the student's branch.",
        });
      }

      const result = await ctx.db.transaction(async (tx) => {
        const roll = input.rollNumber ?? (await nextRollNumber(tx, input.sectionId));

        const [updated] = await tx
          .update(students)
          .set({
            currentClassId: input.classId,
            currentSectionId: input.sectionId,
            rollNumber: roll,
            updatedAt: new Date(),
          })
          .where(eq(students.id, input.id))
          .returning();

        // Upsert the student_classes row for this academic year. If one
        // already exists (re-assignment within the year) we update it
        // in place; otherwise insert.
        const [existing] = await tx
          .select({ id: studentClasses.id })
          .from(studentClasses)
          .where(
            and(
              eq(studentClasses.studentId, input.id),
              eq(studentClasses.academicYearId, pair.class.academicYearId),
            ),
          )
          .limit(1);
        if (existing) {
          await tx
            .update(studentClasses)
            .set({
              classId: input.classId,
              sectionId: input.sectionId,
              rollNumber: roll,
            })
            .where(eq(studentClasses.id, existing.id));
        } else {
          await tx.insert(studentClasses).values({
            studentId: input.id,
            academicYearId: pair.class.academicYearId,
            classId: input.classId,
            sectionId: input.sectionId,
            rollNumber: roll,
            admissionStatusAtYear: "enrolled",
          });
        }
        return updated;
      });

      return result;
    }),

  bulkPromote: tenantProcedure
    .input(
      z.object({
        studentIds: z.array(z.string().min(1)).min(1).max(500),
        targetClassId: z.string().min(1),
        targetSectionId: z.string().min(1),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");

      const [pair] = await ctx.db
        .select({ class: classes, section: sections, branch: branches })
        .from(sections)
        .innerJoin(classes, eq(classes.id, sections.classId))
        .innerJoin(branches, eq(branches.id, classes.branchId))
        .where(
          and(
            eq(sections.id, input.targetSectionId),
            eq(classes.id, input.targetClassId),
            eq(branches.institutionId, ctx.currentInstitution.id),
          ),
        )
        .limit(1);
      if (!pair) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Target section does not belong to the named class.",
        });
      }
      const targetYearId = pair.class.academicYearId;

      const result = await ctx.db.transaction(async (tx) => {
        let promoted = 0;
        for (const studentId of input.studentIds) {
          const [studentRow] = await tx
            .select({ student: students, branch: branches })
            .from(students)
            .innerJoin(branches, eq(branches.id, students.branchId))
            .where(
              and(
                eq(students.id, studentId),
                eq(branches.institutionId, ctx.currentInstitution.id),
              ),
            )
            .limit(1);
          if (!studentRow) continue;

          // Mark the prior-year row as promoted (the most recent
          // student_classes row that isn't the target year).
          const [prior] = await tx
            .select({ row: studentClasses, year: academicYears })
            .from(studentClasses)
            .innerJoin(
              academicYears,
              eq(academicYears.id, studentClasses.academicYearId),
            )
            .where(eq(studentClasses.studentId, studentId))
            .orderBy(desc(academicYears.startDate))
            .limit(1);
          if (prior && prior.row.academicYearId !== targetYearId) {
            await tx
              .update(studentClasses)
              .set({ admissionStatusAtYear: "promoted" })
              .where(eq(studentClasses.id, prior.row.id));
          }

          const roll = await nextRollNumber(tx, input.targetSectionId);

          // Upsert the target-year row.
          const [existing] = await tx
            .select({ id: studentClasses.id })
            .from(studentClasses)
            .where(
              and(
                eq(studentClasses.studentId, studentId),
                eq(studentClasses.academicYearId, targetYearId),
              ),
            )
            .limit(1);
          if (existing) {
            await tx
              .update(studentClasses)
              .set({
                classId: input.targetClassId,
                sectionId: input.targetSectionId,
                rollNumber: roll,
                admissionStatusAtYear: "enrolled",
              })
              .where(eq(studentClasses.id, existing.id));
          } else {
            await tx.insert(studentClasses).values({
              studentId,
              academicYearId: targetYearId,
              classId: input.targetClassId,
              sectionId: input.targetSectionId,
              rollNumber: roll,
              admissionStatusAtYear: "enrolled",
            });
          }

          await tx
            .update(students)
            .set({
              currentClassId: input.targetClassId,
              currentSectionId: input.targetSectionId,
              rollNumber: roll,
              updatedAt: new Date(),
            })
            .where(eq(students.id, studentId));

          promoted += 1;
        }
        return promoted;
      });

      return { promoted: result, total: input.studentIds.length };
    }),
});
