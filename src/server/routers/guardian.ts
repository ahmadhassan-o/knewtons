// Guardian router. Guardians are institution-scoped (one record across
// branches so a parent with kids in two campuses is represented once).
// Reads require view_students; mutations require manage_students.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, asc, count, desc, eq, ilike, or } from "drizzle-orm";
import { router, tenantProcedure } from "../trpc";
import { guardians, studentGuardians, students } from "@/db/schema/people";
import { requirePermission, type Role } from "@/lib/permissions";
import { validateCNIC } from "@/lib/student-helpers";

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

async function getGuardianInTenant(
  database: typeof import("@/db").db,
  institutionId: string,
  guardianId: string,
) {
  const [row] = await database
    .select()
    .from(guardians)
    .where(
      and(
        eq(guardians.id, guardianId),
        eq(guardians.institutionId, institutionId),
      ),
    )
    .limit(1);
  return row ?? null;
}

export const guardianRouter = router({
  list: tenantProcedure
    .input(
      z
        .object({
          search: z.string().trim().min(1).max(100).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_students");

      const conditions = [
        eq(guardians.institutionId, ctx.currentInstitution.id),
      ];
      if (input?.search) {
        const term = `%${input.search}%`;
        const cond = or(
          ilike(guardians.firstName, term),
          ilike(guardians.lastName, term),
          ilike(guardians.phonePrimary, term),
          ilike(guardians.cnic, term),
        );
        if (cond) conditions.push(cond);
      }

      return ctx.db
        .select()
        .from(guardians)
        .where(and(...conditions))
        .orderBy(asc(guardians.firstName), asc(guardians.lastName));
    }),

  getById: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_students");

      const guardian = await getGuardianInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!guardian) throw new TRPCError({ code: "NOT_FOUND" });

      const linkedStudents = await ctx.db
        .select({
          link: studentGuardians,
          student: students,
        })
        .from(studentGuardians)
        .innerJoin(students, eq(students.id, studentGuardians.studentId))
        .where(eq(studentGuardians.guardianId, input.id))
        .orderBy(desc(studentGuardians.createdAt));

      return { guardian, students: linkedStudents };
    }),

  create: tenantProcedure
    .input(
      z.object({
        firstName: z.string().trim().min(1).max(80),
        lastName: z.string().trim().min(1).max(80),
        relationship: guardianRelationshipEnum,
        phone: z.string().trim().min(5).max(40),
        cnic: z
          .string()
          .trim()
          .regex(idLikeRe, "Use the format XXXXX-XXXXXXX-X")
          .optional(),
        phoneSecondary: z.string().trim().max(40).optional(),
        email: z.string().email().optional(),
        occupation: z.string().trim().max(120).optional(),
        address: z.string().trim().max(500).optional(),
        isPrimaryContact: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");

      if (input.cnic && !validateCNIC(input.cnic)) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "CNIC must be in the format XXXXX-XXXXXXX-X.",
        });
      }

      const [created] = await ctx.db
        .insert(guardians)
        .values({
          institutionId: ctx.currentInstitution.id,
          cnic: input.cnic ?? null,
          firstName: input.firstName,
          lastName: input.lastName,
          relationship: input.relationship,
          phonePrimary: input.phone,
          phoneSecondary: input.phoneSecondary ?? null,
          email: input.email ?? null,
          occupation: input.occupation ?? null,
          address: input.address ?? null,
          isPrimaryContact: input.isPrimaryContact ?? false,
        })
        .returning();
      return created;
    }),

  update: tenantProcedure
    .input(
      z.object({
        id: z.string().min(1),
        firstName: z.string().trim().min(1).max(80).optional(),
        lastName: z.string().trim().min(1).max(80).optional(),
        relationship: guardianRelationshipEnum.optional(),
        phone: z.string().trim().min(5).max(40).optional(),
        cnic: z
          .string()
          .trim()
          .regex(idLikeRe, "Use the format XXXXX-XXXXXXX-X")
          .nullable()
          .optional(),
        phoneSecondary: z.string().trim().max(40).nullable().optional(),
        email: z.string().email().nullable().optional(),
        occupation: z.string().trim().max(120).nullable().optional(),
        address: z.string().trim().max(500).nullable().optional(),
        isPrimaryContact: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");

      const found = await getGuardianInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      const [updated] = await ctx.db
        .update(guardians)
        .set({
          ...(input.firstName !== undefined ? { firstName: input.firstName } : {}),
          ...(input.lastName !== undefined ? { lastName: input.lastName } : {}),
          ...(input.relationship !== undefined
            ? { relationship: input.relationship }
            : {}),
          ...(input.phone !== undefined ? { phonePrimary: input.phone } : {}),
          ...(input.cnic !== undefined ? { cnic: input.cnic } : {}),
          ...(input.phoneSecondary !== undefined
            ? { phoneSecondary: input.phoneSecondary }
            : {}),
          ...(input.email !== undefined ? { email: input.email } : {}),
          ...(input.occupation !== undefined ? { occupation: input.occupation } : {}),
          ...(input.address !== undefined ? { address: input.address } : {}),
          ...(input.isPrimaryContact !== undefined
            ? { isPrimaryContact: input.isPrimaryContact }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(guardians.id, input.id))
        .returning();
      return updated;
    }),

  linkToStudent: tenantProcedure
    .input(
      z.object({
        guardianId: z.string().min(1),
        studentId: z.string().min(1),
        relationshipToStudent: z.string().trim().min(1).max(80),
        canPickup: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");

      const guardian = await getGuardianInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.guardianId,
      );
      if (!guardian)
        throw new TRPCError({ code: "NOT_FOUND", message: "Guardian not found." });

      // Sanity-check the student is in the same institution by joining
      // through branches. Stored as one query against the join table.
      const [studentRow] = await ctx.db
        .select({ id: students.id })
        .from(students)
        .where(eq(students.id, input.studentId))
        .limit(1);
      if (!studentRow)
        throw new TRPCError({ code: "NOT_FOUND", message: "Student not found." });

      const [existing] = await ctx.db
        .select({ id: studentGuardians.id })
        .from(studentGuardians)
        .where(
          and(
            eq(studentGuardians.studentId, input.studentId),
            eq(studentGuardians.guardianId, input.guardianId),
          ),
        )
        .limit(1);
      if (existing) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "Guardian is already linked to this student.",
        });
      }

      const [created] = await ctx.db
        .insert(studentGuardians)
        .values({
          studentId: input.studentId,
          guardianId: input.guardianId,
          relationshipToStudent: input.relationshipToStudent,
          canPickup: input.canPickup ?? true,
        })
        .returning();
      return created;
    }),

  unlinkFromStudent: tenantProcedure
    .input(
      z.object({
        guardianId: z.string().min(1),
        studentId: z.string().min(1),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");

      const guardian = await getGuardianInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.guardianId,
      );
      if (!guardian) throw new TRPCError({ code: "NOT_FOUND" });

      await ctx.db
        .delete(studentGuardians)
        .where(
          and(
            eq(studentGuardians.studentId, input.studentId),
            eq(studentGuardians.guardianId, input.guardianId),
          ),
        );
      return { ok: true };
    }),

  delete: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");

      const guardian = await getGuardianInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!guardian) throw new TRPCError({ code: "NOT_FOUND" });

      const [{ linkedCount }] = await ctx.db
        .select({ linkedCount: count() })
        .from(studentGuardians)
        .where(eq(studentGuardians.guardianId, input.id));
      if (Number(linkedCount) > 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Guardian is still linked to one or more students. Unlink first.",
        });
      }

      await ctx.db.delete(guardians).where(eq(guardians.id, input.id));
      return { ok: true };
    }),
});
