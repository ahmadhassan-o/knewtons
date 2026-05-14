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
import { and, asc, desc, eq, ilike, isNull, or, sql } from "drizzle-orm";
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
import { logAction } from "@/lib/audit";

// Phase J: a single source of truth for the soft-delete filter used
// by every default listing of students. Importing the SQL fragment
// keeps callers honest and lets greppers find every site.
export const studentNotDeleted = isNull(students.deletedAt);
import { fireWelcomeTrigger } from "@/lib/welcome-trigger";
import {
  detectSiblings,
  generateGRNumber,
  nextRollNumber,
  validateBForm,
  validateCNIC,
} from "@/lib/student-helpers";
import { inArray } from "drizzle-orm";
import { importStudentRowSchema } from "@/lib/import-schemas";
import { assertStudentLimit } from "./branch";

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
  options: { includeDeleted?: boolean } = {},
) {
  const conditions = [
    eq(students.id, studentId),
    eq(branches.institutionId, institutionId),
  ];
  if (!options.includeDeleted) conditions.push(studentNotDeleted);
  const [row] = await database
    .select({ student: students, branch: branches })
    .from(students)
    .innerJoin(branches, eq(branches.id, students.branchId))
    .where(and(...conditions))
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
        // Phase J: includeDeleted=true is opt-in for archive views.
        // Default false means soft-deleted students never leak into
        // the active roster.
        includeDeleted: z.boolean().default(false),
        // When true, the result *only* contains soft-deleted rows —
        // used by the /students/archive page so it doesn't have to
        // filter client-side.
        deletedOnly: z.boolean().default(false),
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
      if (input.deletedOnly) {
        conditions.push(sql`${students.deletedAt} is not null`);
      } else if (!input.includeDeleted) {
        conditions.push(studentNotDeleted);
      }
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
            // Hide soft-deleted siblings from the panel.
            studentNotDeleted,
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

      await logAction({
        ctx,
        action: "student.created",
        entityType: "student",
        entityId: result.id,
        entityLabel: `${result.firstName} ${result.lastName}`,
        branchId: result.branchId,
      });

      // Welcome message — non-blocking. Read settings inside the helper
      // so a missing notification_settings row never breaks admission.
      void fireWelcomeTrigger({
        db: ctx.db,
        institutionId: ctx.currentInstitution.id,
        branchId: result.branchId,
        studentId: result.id,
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
      if (updated) {
        await logAction({
          ctx,
          action: "student.updated",
          entityType: "student",
          entityId: updated.id,
          entityLabel: `${updated.firstName} ${updated.lastName}`,
          branchId: updated.branchId,
        });
      }
      return updated;
    }),

  // Set or clear the student photo URL. The actual file write happens
  // in /api/upload/student-photo; this procedure just persists the
  // returned URL on the student row (or null to detach the photo).
  updatePhoto: tenantProcedure
    .input(
      z.object({
        studentId: z.string().min(1),
        photoUrl: z.string().trim().max(500).nullable(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");

      const found = await getStudentInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.studentId,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      // Branch admins are constrained to their own branch.
      if (
        ctx.currentMembership.branchId &&
        ctx.currentMembership.branchId !== found.student.branchId &&
        ctx.currentMembership.role !== "owner"
      ) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "You can only edit students in your own branch.",
        });
      }

      const [updated] = await ctx.db
        .update(students)
        .set({
          photoUrl: input.photoUrl,
          updatedAt: new Date(),
        })
        .where(eq(students.id, input.studentId))
        .returning();

      if (updated) {
        await logAction({
          ctx,
          action: input.photoUrl ? "student.photo_set" : "student.photo_removed",
          entityType: "student",
          entityId: updated.id,
          entityLabel: `${updated.firstName} ${updated.lastName}`,
          branchId: updated.branchId,
        });
      }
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

      if (updated) {
        await logAction({
          ctx,
          action: "student.transferred",
          entityType: "student",
          entityId: updated.id,
          entityLabel: `${updated.firstName} ${updated.lastName}`,
          branchId: updated.branchId,
          details: {
            fromBranchId: found.student.branchId,
            toBranchId: input.newBranchId,
            reason: input.reason ?? null,
          },
        });
      }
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
      if (updated) {
        await logAction({
          ctx,
          action: "student.withdrawn",
          entityType: "student",
          entityId: updated.id,
          entityLabel: `${updated.firstName} ${updated.lastName}`,
          branchId: updated.branchId,
          details: { reason: input.reason },
        });
      }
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

  // CSV-import validation. Each row is a mapped string-valued record from
  // the wizard's column-mapper. We run row-level Zod validation, then
  // cross-check class / section names and detect siblings within the
  // batch via shared guardian CNIC.
  validateImportBatch: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        rows: z
          .array(z.record(z.string(), z.string()))
          .min(1)
          .max(2000),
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

      // Active classes for this branch (with sections) — we resolve names.
      const activeYearId = await getActiveAcademicYearId(
        ctx.db,
        ctx.currentInstitution.id,
      );
      const classRows = await ctx.db
        .select({ class: classes, section: sections })
        .from(classes)
        .leftJoin(sections, eq(sections.classId, classes.id))
        .where(
          and(
            eq(classes.branchId, input.branchId),
            eq(classes.academicYearId, activeYearId),
          ),
        );

      type ClassResolved = {
        id: string;
        name: string;
        sections: { id: string; name: string }[];
      };
      const classByName = new Map<string, ClassResolved>();
      for (const r of classRows) {
        const key = r.class.name.toLowerCase();
        const existing = classByName.get(key);
        if (existing) {
          if (r.section)
            existing.sections.push({
              id: r.section.id,
              name: r.section.name,
            });
        } else {
          classByName.set(key, {
            id: r.class.id,
            name: r.class.name,
            sections: r.section
              ? [{ id: r.section.id, name: r.section.name }]
              : [],
          });
        }
      }

      // First pass: per-row Zod validation.
      type RowResult = {
        rowIndex: number;
        status: "valid" | "warning" | "error";
        issues: string[];
      };
      const cnicCounts = new Map<string, number>();
      for (const row of input.rows) {
        const c = row.guardian1Cnic?.trim();
        if (c) cnicCounts.set(c, (cnicCounts.get(c) ?? 0) + 1);
      }

      const results: RowResult[] = input.rows.map((row, rowIndex) => {
        const issues: string[] = [];
        let hasError = false;
        const parsed = importStudentRowSchema.safeParse(rowToShape(row));
        if (!parsed.success) {
          for (const e of parsed.error.issues) {
            issues.push(`${e.path.join(".") || "row"}: ${e.message}`);
          }
          hasError = true;
        } else {
          // Class / section cross-check.
          if (parsed.data.className) {
            const found = classByName.get(parsed.data.className.toLowerCase());
            if (!found) {
              issues.push(
                `Class "${parsed.data.className}" not found in this branch`,
              );
              hasError = true;
            } else if (parsed.data.sectionName) {
              const sec = found.sections.find(
                (s) =>
                  s.name.toLowerCase() ===
                  parsed.data.sectionName!.toLowerCase(),
              );
              if (!sec) {
                issues.push(
                  `Section "${parsed.data.sectionName}" not found in class "${parsed.data.className}"`,
                );
                hasError = true;
              }
            }
          } else if (parsed.data.sectionName) {
            issues.push("Section provided without a class");
            hasError = true;
          }
          // Sibling detection within batch.
          const cnic = parsed.data.guardian1.cnic;
          if (cnic && (cnicCounts.get(cnic) ?? 0) > 1) {
            issues.push(
              "Sibling detected within batch (shared guardian 1 CNIC)",
            );
          }
          if (!parsed.data.bForm) {
            issues.push("B-Form missing (recommended)");
          }
        }

        return {
          rowIndex,
          status: hasError
            ? ("error" as const)
            : issues.length > 0
              ? ("warning" as const)
              : ("valid" as const),
          issues,
        };
      });

      return {
        results,
        knownClasses: Array.from(classByName.values()).map((c) => ({
          id: c.id,
          name: c.name,
          sections: c.sections,
        })),
      };
    }),

  commitImportBatch: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        rows: z
          .array(z.record(z.string(), z.string()))
          .min(1)
          .max(2000),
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

      const activeYearId = await getActiveAcademicYearId(
        ctx.db,
        ctx.currentInstitution.id,
      );

      const classRows = await ctx.db
        .select({ class: classes, section: sections })
        .from(classes)
        .leftJoin(sections, eq(sections.classId, classes.id))
        .where(
          and(
            eq(classes.branchId, input.branchId),
            eq(classes.academicYearId, activeYearId),
          ),
        );
      type ClassResolved = {
        id: string;
        name: string;
        sections: { id: string; name: string }[];
      };
      const classByName = new Map<string, ClassResolved>();
      for (const r of classRows) {
        const key = r.class.name.toLowerCase();
        const existing = classByName.get(key);
        if (existing) {
          if (r.section)
            existing.sections.push({
              id: r.section.id,
              name: r.section.name,
            });
        } else {
          classByName.set(key, {
            id: r.class.id,
            name: r.class.name,
            sections: r.section
              ? [{ id: r.section.id, name: r.section.name }]
              : [],
          });
        }
      }

      const errors: { rowIndex: number; error: string }[] = [];
      let imported = 0;
      let siblingMatches = 0;

      // Process in chunks of 50 rows, each chunk in its own transaction so
      // a single bad row only rolls back its own chunk.
      const chunkSize = 50;
      for (let start = 0; start < input.rows.length; start += chunkSize) {
        const slice = input.rows.slice(start, start + chunkSize);

        await ctx.db.transaction(async (tx) => {
          for (let i = 0; i < slice.length; i++) {
            const rowIndex = start + i;
            const row = slice[i];
            try {
              const parsed = importStudentRowSchema.safeParse(rowToShape(row));
              if (!parsed.success) {
                errors.push({
                  rowIndex,
                  error: parsed.error.issues
                    .map((e) => `${e.path.join(".") || "row"}: ${e.message}`)
                    .join("; "),
                });
                continue;
              }
              const data = parsed.data;

              let classId: string | null = null;
              let sectionId: string | null = null;
              let resolvedRoll: number | null = null;
              if (data.className) {
                const cls = classByName.get(data.className.toLowerCase());
                if (!cls) {
                  errors.push({
                    rowIndex,
                    error: `Class "${data.className}" not found`,
                  });
                  continue;
                }
                classId = cls.id;
                if (data.sectionName) {
                  const sec = cls.sections.find(
                    (s) =>
                      s.name.toLowerCase() ===
                      data.sectionName!.toLowerCase(),
                  );
                  if (!sec) {
                    errors.push({
                      rowIndex,
                      error: `Section "${data.sectionName}" not in class "${data.className}"`,
                    });
                    continue;
                  }
                  sectionId = sec.id;
                  resolvedRoll =
                    data.rollNumber ?? (await nextRollNumber(tx, sec.id));
                }
              }

              const grNumber = await generateGRNumber(
                tx,
                ctx.currentInstitution.id,
              );

              const [studentRow] = await tx
                .insert(students)
                .values({
                  branchId: input.branchId,
                  grNumber,
                  bForm: data.bForm ?? null,
                  firstName: data.firstName,
                  lastName: data.lastName,
                  dateOfBirth: data.dateOfBirth,
                  gender: data.gender,
                  religion: data.religion ?? null,
                  bloodGroup: data.bloodGroup ?? null,
                  nationality: "Pakistani",
                  address: data.address ?? null,
                  currentClassId: classId,
                  currentSectionId: sectionId,
                  rollNumber: resolvedRoll,
                  admissionDate: data.admissionDate ?? null,
                  previousSchool: data.previousSchool ?? null,
                  medicalNotes: data.medicalNotes ?? null,
                  emergencyContact: data.emergencyContact ?? null,
                })
                .returning();
              if (!studentRow) {
                errors.push({ rowIndex, error: "Insert failed" });
                continue;
              }

              const guardiansInput = [data.guardian1];
              if (
                data.guardian2?.firstName &&
                data.guardian2.lastName &&
                data.guardian2.phone
              ) {
                guardiansInput.push({
                  firstName: data.guardian2.firstName,
                  lastName: data.guardian2.lastName,
                  relationship: data.guardian2.relationship ?? "guardian",
                  phone: data.guardian2.phone,
                  cnic: data.guardian2.cnic,
                  email: data.guardian2.email,
                });
              }

              for (const g of guardiansInput) {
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
                  if (existing) {
                    guardianId = existing.id;
                    siblingMatches += 1;
                  }
                }
                if (!guardianId) {
                  const [created] = await tx
                    .insert(guardians)
                    .values({
                      institutionId: ctx.currentInstitution.id,
                      cnic: g.cnic ?? null,
                      firstName: g.firstName,
                      lastName: g.lastName,
                      relationship: g.relationship as
                        | "father"
                        | "mother"
                        | "brother"
                        | "sister"
                        | "uncle"
                        | "aunt"
                        | "grandfather"
                        | "grandmother"
                        | "guardian"
                        | "other",
                      phonePrimary: g.phone,
                      email: g.email ?? null,
                      isPrimaryContact: false,
                    })
                    .returning();
                  if (!created) {
                    errors.push({
                      rowIndex,
                      error: "Could not create guardian",
                    });
                    continue;
                  }
                  guardianId = created.id;
                }
                await tx.insert(studentGuardians).values({
                  studentId: studentRow.id,
                  guardianId,
                  relationshipToStudent: g.relationship as string,
                  canPickup: true,
                });
              }

              if (classId && sectionId) {
                await tx.insert(studentClasses).values({
                  studentId: studentRow.id,
                  academicYearId: activeYearId,
                  classId,
                  sectionId,
                  rollNumber: resolvedRoll,
                  admissionStatusAtYear: "enrolled",
                });
              }

              imported += 1;
            } catch (e) {
              errors.push({
                rowIndex,
                error: e instanceof Error ? e.message : "Insert failed",
              });
            }
          }
        });
      }

      return { imported, errors, siblingMatches };
    }),

  // Phase J — soft delete. Records who/when/why; row stays in the DB
  // so attendance, marks, and fees keep their FK targets. Active list
  // queries default-filter `deleted_at IS NULL`.
  softDelete: tenantProcedure
    .input(
      z.object({
        studentId: z.string().min(1),
        reason: z.string().trim().max(500).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");

      const found = await getStudentInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.studentId,
        { includeDeleted: true },
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });
      if (found.student.deletedAt) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Student is already archived.",
        });
      }
      // Branch admins are constrained to their own branch by the
      // gate at the page layer, but we re-check here so a direct API
      // call from outside that branch can't sneak through.
      if (
        ctx.currentMembership.branchId &&
        ctx.currentMembership.branchId !== found.student.branchId &&
        ctx.currentMembership.role !== "owner"
      ) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "You can only archive students in your own branch.",
        });
      }

      const [updated] = await ctx.db
        .update(students)
        .set({
          deletedAt: new Date(),
          deletedByUserId: ctx.user.id,
          deleteReason: input.reason ?? null,
          updatedAt: new Date(),
        })
        .where(eq(students.id, input.studentId))
        .returning();

      await logAction({
        ctx,
        action: "student.deleted",
        entityType: "student",
        entityId: found.student.id,
        entityLabel: `${found.student.firstName} ${found.student.lastName}`,
        branchId: found.student.branchId,
        details: {
          grNumber: found.student.grNumber,
          reason: input.reason ?? null,
        },
      });

      return updated;
    }),

  restore: tenantProcedure
    .input(z.object({ studentId: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");

      const found = await getStudentInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.studentId,
        { includeDeleted: true },
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });
      if (!found.student.deletedAt) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Student is not archived.",
        });
      }
      if (
        ctx.currentMembership.branchId &&
        ctx.currentMembership.branchId !== found.student.branchId &&
        ctx.currentMembership.role !== "owner"
      ) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "You can only restore students in your own branch.",
        });
      }

      const [updated] = await ctx.db
        .update(students)
        .set({
          deletedAt: null,
          deletedByUserId: null,
          deleteReason: null,
          updatedAt: new Date(),
        })
        .where(eq(students.id, input.studentId))
        .returning();

      await logAction({
        ctx,
        action: "student.restored",
        entityType: "student",
        entityId: found.student.id,
        entityLabel: `${found.student.firstName} ${found.student.lastName}`,
        branchId: found.student.branchId,
        details: { grNumber: found.student.grNumber },
      });

      return updated;
    }),

  // Bulk-import path used by /b/[branchId]/students/import. Validates
  // and rolls the whole batch in one transaction — if a single row
  // fails server-side validation, no rows are committed. The plan
  // limit check fires first; we deliberately don't enforce it on the
  // single-create path yet, so existing UIs continue working
  // unchanged.
  //
  // Required fields per row: firstName, lastName, className. Everything
  // else is best-effort — missing dateOfBirth gets a 1900-01-01
  // placeholder and missing gender defaults to "other", flagged in the
  // import UI so the operator knows to edit them later.
  bulkImport: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        students: z
          .array(
            z.object({
              firstName: z.string().trim().min(1).max(50),
              lastName: z.string().trim().min(1).max(50),
              className: z.string().trim().min(1).max(80),
              sectionName: z.string().trim().min(1).max(80).nullable(),
              rollNumber: z.number().int().min(0).nullable(),
              dateOfBirth: z
                .string()
                .regex(/^\d{4}-\d{2}-\d{2}$/)
                .nullable(),
              gender: z.enum(["male", "female", "other"]).nullable(),
              guardianName: z.string().trim().max(160).nullable(),
              guardianPhone: z.string().trim().max(40).nullable(),
              admissionDate: z
                .string()
                .regex(/^\d{4}-\d{2}-\d{2}$/)
                .nullable(),
              address: z.string().trim().max(500).nullable(),
              cnic: z
                .string()
                .trim()
                .regex(idLikeRe)
                .nullable(),
            }),
          )
          .min(1)
          .max(1000),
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

      await assertStudentLimit(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
        input.students.length,
      );

      // Resolve class + section names to ids once. Case-insensitive
      // match within the branch; sections are joined to validate the
      // (class, section) pair belongs together.
      const branchClasses = await ctx.db
        .select({
          id: classes.id,
          name: classes.name,
          academicYearId: classes.academicYearId,
        })
        .from(classes)
        .where(eq(classes.branchId, input.branchId));

      const classByName = new Map(
        branchClasses.map((c) => [c.name.toLowerCase(), c]),
      );

      const branchSections = branchClasses.length
        ? await ctx.db
            .select({
              id: sections.id,
              name: sections.name,
              classId: sections.classId,
            })
            .from(sections)
            .where(
              inArray(
                sections.classId,
                branchClasses.map((c) => c.id),
              ),
            )
        : [];
      const sectionsByClass = new Map<string, typeof branchSections>();
      for (const s of branchSections) {
        const list = sectionsByClass.get(s.classId) ?? [];
        list.push(s);
        sectionsByClass.set(s.classId, list);
      }

      // Server-side row validation. Any failure short-circuits and
      // returns the error list — the client surfaces them inline.
      const errors: { rowIndex: number; message: string }[] = [];
      const resolved: Array<{
        row: (typeof input.students)[number];
        classId: string;
        sectionId: string | null;
        academicYearId: string;
        rowIndex: number;
      }> = [];

      for (let i = 0; i < input.students.length; i++) {
        const row = input.students[i]!;
        const rowIndex = i + 2; // mirrors the CSV view (header = 1)
        const klass = classByName.get(row.className.toLowerCase());
        if (!klass) {
          errors.push({
            rowIndex,
            message: `class_name "${row.className}" not found in this branch`,
          });
          continue;
        }
        let sectionId: string | null = null;
        if (row.sectionName) {
          const sec = (sectionsByClass.get(klass.id) ?? []).find(
            (s) => s.name.toLowerCase() === row.sectionName!.toLowerCase(),
          );
          if (!sec) {
            errors.push({
              rowIndex,
              message: `section "${row.sectionName}" not found in class "${klass.name}"`,
            });
            continue;
          }
          sectionId = sec.id;
        }
        resolved.push({
          row,
          classId: klass.id,
          sectionId,
          academicYearId: klass.academicYearId,
          rowIndex,
        });
      }

      if (errors.length > 0) {
        return { imported: 0, errors };
      }

      // Single transaction: any insert failure rolls the whole batch
      // back. GR numbers and roll numbers are generated per-row inside
      // the tx so we don't burn ids on a failed batch.
      let imported = 0;
      await ctx.db.transaction(async (tx) => {
        for (const r of resolved) {
          const grNumber = await generateGRNumber(
            tx,
            ctx.currentInstitution.id,
          );

          // Roll number: explicit value wins; otherwise auto-assign
          // when a section is set. Without a section we leave it null.
          let rollNumber: number | null = r.row.rollNumber;
          if (rollNumber === null && r.sectionId) {
            rollNumber = await nextRollNumber(tx, r.sectionId);
          }

          const [studentRow] = await tx
            .insert(students)
            .values({
              branchId: input.branchId,
              grNumber,
              firstName: r.row.firstName,
              lastName: r.row.lastName,
              // DOB is NOT NULL in the DB; we accept the import without
              // it but stamp a sentinel the UI can detect + nag.
              dateOfBirth: r.row.dateOfBirth ?? "1900-01-01",
              gender: r.row.gender ?? "other",
              bForm: r.row.cnic,
              currentClassId: r.classId,
              currentSectionId: r.sectionId,
              rollNumber,
              admissionDate: r.row.admissionDate,
              address: r.row.address,
            })
            .returning();
          if (!studentRow)
            throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

          if (r.row.guardianName && r.row.guardianPhone) {
            const [firstWord, ...rest] = r.row.guardianName.trim().split(/\s+/);
            const guardianFirst = firstWord ?? "Guardian";
            const guardianLast = rest.join(" ") || "—";
            const [guardianRow] = await tx
              .insert(guardians)
              .values({
                institutionId: ctx.currentInstitution.id,
                firstName: guardianFirst,
                lastName: guardianLast,
                relationship: "guardian",
                phonePrimary: r.row.guardianPhone,
                isPrimaryContact: true,
              })
              .returning();
            if (guardianRow) {
              await tx.insert(studentGuardians).values({
                studentId: studentRow.id,
                guardianId: guardianRow.id,
                relationshipToStudent: "guardian",
                canPickup: true,
              });
            }
          }

          if (r.sectionId) {
            // student_classes.sectionId is NOT NULL — only insert the
            // year-level enrolment row when we have a real section to
            // point at. Matches single-create behaviour.
            await tx.insert(studentClasses).values({
              studentId: studentRow.id,
              academicYearId: r.academicYearId,
              classId: r.classId,
              sectionId: r.sectionId,
              rollNumber,
              admissionStatusAtYear: "enrolled",
            });
          }

          imported++;
        }
      });

      await logAction({
        ctx,
        action: "student.bulk_imported",
        entityType: "branch",
        entityId: input.branchId,
        entityLabel: branch.name,
        branchId: input.branchId,
        details: { count: imported },
      });

      return { imported, errors: [] as { rowIndex: number; message: string }[] };
    }),
});

// Map a raw mapped row (string keys → string values) into the shape the
// import Zod schema expects. The CSV-import wizard already mapped source
// columns to our canonical field names, so we just split out guardian1 /
// guardian2 here. Empty strings collapse to undefined so optionals
// behave as "absent".
function rowToShape(row: Record<string, string>) {
  const v = (key: string) => {
    const raw = row[key];
    if (raw === undefined || raw === null) return undefined;
    const s = String(raw).trim();
    return s === "" ? undefined : s;
  };
  return {
    firstName: v("firstName"),
    lastName: v("lastName"),
    dateOfBirth: v("dateOfBirth"),
    gender: v("gender"),
    bForm: v("bForm"),
    religion: v("religion"),
    bloodGroup: v("bloodGroup"),
    address: v("address"),
    className: v("className"),
    sectionName: v("sectionName"),
    rollNumber: v("rollNumber"),
    admissionDate: v("admissionDate"),
    previousSchool: v("previousSchool"),
    medicalNotes: v("medicalNotes"),
    emergencyContact: v("emergencyContact"),
    guardian1: {
      firstName: v("guardian1FirstName"),
      lastName: v("guardian1LastName"),
      relationship: v("guardian1Relationship"),
      phone: v("guardian1Phone"),
      cnic: v("guardian1Cnic"),
      email: v("guardian1Email"),
    },
    guardian2:
      v("guardian2FirstName") || v("guardian2LastName") || v("guardian2Phone")
        ? {
            firstName: v("guardian2FirstName"),
            lastName: v("guardian2LastName"),
            relationship: v("guardian2Relationship"),
            phone: v("guardian2Phone"),
          }
        : undefined,
  };
}
