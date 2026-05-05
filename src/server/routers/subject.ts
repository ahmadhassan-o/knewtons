// Subject router. Subjects live at the institution level (so a student
// transferring branches keeps the same subject catalog) but per-class
// overrides — max marks, passing — are stored in class_subjects.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, asc, eq, inArray } from "drizzle-orm";
import { router, tenantProcedure } from "../trpc";
import { branches } from "@/db/schema/branches";
import { classes } from "@/db/schema/classes";
import { subjects, classSubjects } from "@/db/schema/exams";
import { requirePermission, type Role } from "@/lib/permissions";

const codeSchema = z
  .string()
  .trim()
  .min(2)
  .max(20)
  .regex(/^[A-Z0-9_]+$/, "Uppercase letters, digits, underscore only");

async function ensureClassInTenant(
  database: typeof import("@/db").db,
  institutionId: string,
  classId: string,
): Promise<{ branchId: string }> {
  const [row] = await database
    .select({ branchId: classes.branchId })
    .from(classes)
    .innerJoin(branches, eq(branches.id, classes.branchId))
    .where(
      and(
        eq(classes.id, classId),
        eq(branches.institutionId, institutionId),
      ),
    )
    .limit(1);
  if (!row)
    throw new TRPCError({ code: "NOT_FOUND", message: "Class not found." });
  return row;
}

export const subjectRouter = router({
  list: tenantProcedure
    .input(z.object({ includeInactive: z.boolean().default(false) }).optional())
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_exams");
      const conditions = [
        eq(subjects.institutionId, ctx.currentInstitution.id),
      ];
      if (!input?.includeInactive)
        conditions.push(eq(subjects.isActive, true));
      return ctx.db
        .select()
        .from(subjects)
        .where(and(...conditions))
        .orderBy(asc(subjects.displayOrder), asc(subjects.name));
    }),

  create: tenantProcedure
    .input(
      z.object({
        name: z.string().trim().min(1).max(80),
        code: codeSchema,
        displayOrder: z.number().int().min(0).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_exams");
      const code = input.code.toUpperCase();
      const [dupe] = await ctx.db
        .select({ id: subjects.id })
        .from(subjects)
        .where(
          and(
            eq(subjects.institutionId, ctx.currentInstitution.id),
            eq(subjects.code, code),
          ),
        )
        .limit(1);
      if (dupe) {
        throw new TRPCError({
          code: "CONFLICT",
          message: `A subject with code "${code}" already exists.`,
        });
      }
      const [created] = await ctx.db
        .insert(subjects)
        .values({
          institutionId: ctx.currentInstitution.id,
          name: input.name,
          code,
          displayOrder: input.displayOrder ?? 0,
        })
        .returning();
      return created;
    }),

  update: tenantProcedure
    .input(
      z.object({
        id: z.string().min(1),
        name: z.string().trim().min(1).max(80).optional(),
        code: codeSchema.optional(),
        displayOrder: z.number().int().min(0).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_exams");
      const [existing] = await ctx.db
        .select()
        .from(subjects)
        .where(
          and(
            eq(subjects.id, input.id),
            eq(subjects.institutionId, ctx.currentInstitution.id),
          ),
        )
        .limit(1);
      if (!existing) throw new TRPCError({ code: "NOT_FOUND" });

      if (input.code) {
        const code = input.code.toUpperCase();
        if (code !== existing.code) {
          const [dupe] = await ctx.db
            .select({ id: subjects.id })
            .from(subjects)
            .where(
              and(
                eq(subjects.institutionId, ctx.currentInstitution.id),
                eq(subjects.code, code),
              ),
            )
            .limit(1);
          if (dupe) {
            throw new TRPCError({
              code: "CONFLICT",
              message: `Code "${code}" already exists.`,
            });
          }
        }
      }

      const [updated] = await ctx.db
        .update(subjects)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.code !== undefined
            ? { code: input.code.toUpperCase() }
            : {}),
          ...(input.displayOrder !== undefined
            ? { displayOrder: input.displayOrder }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(subjects.id, input.id))
        .returning();
      return updated;
    }),

  deactivate: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_exams");
      const [updated] = await ctx.db
        .update(subjects)
        .set({ isActive: false, updatedAt: new Date() })
        .where(
          and(
            eq(subjects.id, input.id),
            eq(subjects.institutionId, ctx.currentInstitution.id),
          ),
        )
        .returning();
      if (!updated) throw new TRPCError({ code: "NOT_FOUND" });
      return updated;
    }),

  activate: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_exams");
      const [updated] = await ctx.db
        .update(subjects)
        .set({ isActive: true, updatedAt: new Date() })
        .where(
          and(
            eq(subjects.id, input.id),
            eq(subjects.institutionId, ctx.currentInstitution.id),
          ),
        )
        .returning();
      if (!updated) throw new TRPCError({ code: "NOT_FOUND" });
      return updated;
    }),

  assignToClass: tenantProcedure
    .input(
      z.object({
        classId: z.string().min(1),
        subjectId: z.string().min(1),
        maxMarks: z.number().int().min(1).max(1000).default(100),
        passingMarks: z.number().int().min(0).max(1000).default(33),
        displayOrder: z.number().int().min(0).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_exams");
      await ensureClassInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.classId,
      );

      // Confirm the subject belongs to this institution.
      const [subj] = await ctx.db
        .select({ id: subjects.id })
        .from(subjects)
        .where(
          and(
            eq(subjects.id, input.subjectId),
            eq(subjects.institutionId, ctx.currentInstitution.id),
          ),
        )
        .limit(1);
      if (!subj)
        throw new TRPCError({ code: "NOT_FOUND", message: "Subject not found." });

      const [dupe] = await ctx.db
        .select({ id: classSubjects.id })
        .from(classSubjects)
        .where(
          and(
            eq(classSubjects.classId, input.classId),
            eq(classSubjects.subjectId, input.subjectId),
          ),
        )
        .limit(1);
      if (dupe) {
        const [updated] = await ctx.db
          .update(classSubjects)
          .set({
            maxMarks: input.maxMarks,
            passingMarks: input.passingMarks,
            ...(input.displayOrder !== undefined
              ? { displayOrder: input.displayOrder }
              : {}),
            updatedAt: new Date(),
          })
          .where(eq(classSubjects.id, dupe.id))
          .returning();
        return updated;
      }

      const [created] = await ctx.db
        .insert(classSubjects)
        .values({
          classId: input.classId,
          subjectId: input.subjectId,
          maxMarks: input.maxMarks,
          passingMarks: input.passingMarks,
          displayOrder: input.displayOrder ?? 0,
        })
        .returning();
      return created;
    }),

  unassignFromClass: tenantProcedure
    .input(
      z.object({
        classId: z.string().min(1),
        subjectId: z.string().min(1),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_exams");
      await ensureClassInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.classId,
      );
      await ctx.db
        .delete(classSubjects)
        .where(
          and(
            eq(classSubjects.classId, input.classId),
            eq(classSubjects.subjectId, input.subjectId),
          ),
        );
      return { ok: true };
    }),

  listForClass: tenantProcedure
    .input(z.object({ classId: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_exams");
      await ensureClassInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.classId,
      );
      return ctx.db
        .select({
          assignment: classSubjects,
          subject: subjects,
        })
        .from(classSubjects)
        .innerJoin(subjects, eq(subjects.id, classSubjects.subjectId))
        .where(eq(classSubjects.classId, input.classId))
        .orderBy(asc(classSubjects.displayOrder), asc(subjects.name));
    }),

  // Bulk lookup for several classes at once — drives the exam wizard's
  // step 3 where each picked class shows its subject defaults.
  listForClasses: tenantProcedure
    .input(z.object({ classIds: z.array(z.string().min(1)).min(1).max(50) }))
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_exams");
      // Tenant scope: every class must live in this institution.
      const owned = await ctx.db
        .select({ id: classes.id })
        .from(classes)
        .innerJoin(branches, eq(branches.id, classes.branchId))
        .where(
          and(
            inArray(classes.id, input.classIds),
            eq(branches.institutionId, ctx.currentInstitution.id),
          ),
        );
      if (owned.length !== input.classIds.length) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "One or more classes don't belong to this tenant.",
        });
      }
      return ctx.db
        .select({
          assignment: classSubjects,
          subject: subjects,
        })
        .from(classSubjects)
        .innerJoin(subjects, eq(subjects.id, classSubjects.subjectId))
        .where(inArray(classSubjects.classId, input.classIds))
        .orderBy(asc(classSubjects.displayOrder), asc(subjects.name));
    }),
});
