// Fee template router. Institution-wide templates that define a
// standard fee schedule (lines reference fee_categories by *code* so the
// template is portable across branches). applyToClass materialises the
// template into fee_structures rows for a given branch+class+year and
// refuses with a clear error when the target branch is missing any of
// the required category codes.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { router, tenantProcedure } from "../trpc";
import { branches } from "@/db/schema/branches";
import { classes } from "@/db/schema/classes";
import { academicYears } from "@/db/schema/academics";
import {
  feeCategories,
  feeStructures,
  feeTemplates,
  feeTemplateLines,
} from "@/db/schema/fees";
import { requirePermission, type Role } from "@/lib/permissions";
import { logAction } from "@/lib/audit";

const codeSchema = z
  .string()
  .trim()
  .min(2)
  .max(40)
  .regex(/^[A-Z0-9_]+$/, "Uppercase letters, digits, underscore only");

const lineSchema = z.object({
  feeCategoryCode: codeSchema,
  amount: z.number().nonnegative().max(99_999_999),
  dueDayOfMonth: z.number().int().min(1).max(31).default(10),
  finePerDay: z.number().nonnegative().max(99_999_999).default(0),
  fineAfterDays: z.number().int().min(0).max(365).default(7),
  displayOrder: z.number().int().min(0).default(0),
});

function requireOwner(role: Role | string): void {
  if (role !== "owner") {
    throw new TRPCError({ code: "FORBIDDEN", message: "Owner role required." });
  }
}

// Throw if the membership is branch-scoped (has a branchId) and that
// branch doesn't match the target. Owners + HR pass through.
function requireBranchScope(
  membershipBranchId: string | null,
  targetBranchId: string,
) {
  if (membershipBranchId && membershipBranchId !== targetBranchId) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "You can only apply templates inside your own branch.",
    });
  }
}

async function getTemplateInTenant(
  database: typeof import("@/db").db,
  institutionId: string,
  templateId: string,
) {
  const [row] = await database
    .select()
    .from(feeTemplates)
    .where(
      and(
        eq(feeTemplates.id, templateId),
        eq(feeTemplates.institutionId, institutionId),
      ),
    )
    .limit(1);
  return row ?? null;
}

export const feeTemplateRouter = router({
  list: tenantProcedure
    .input(
      z
        .object({ includeInactive: z.boolean().default(false) })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_fees");
      const conditions = [
        eq(feeTemplates.institutionId, ctx.currentInstitution.id),
      ];
      if (!input?.includeInactive)
        conditions.push(eq(feeTemplates.isActive, true));

      const templates = await ctx.db
        .select()
        .from(feeTemplates)
        .where(and(...conditions))
        .orderBy(desc(feeTemplates.createdAt));

      if (templates.length === 0) return [];

      const counts = await ctx.db
        .select({
          templateId: feeTemplateLines.templateId,
          n: sql<string>`count(*)::int`.as("n"),
        })
        .from(feeTemplateLines)
        .where(
          inArray(
            feeTemplateLines.templateId,
            templates.map((t) => t.id),
          ),
        )
        .groupBy(feeTemplateLines.templateId);
      const countMap = new Map(counts.map((c) => [c.templateId, Number(c.n)]));

      return templates.map((t) => ({ ...t, lineCount: countMap.get(t.id) ?? 0 }));
    }),

  getById: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_fees");
      const template = await getTemplateInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!template) throw new TRPCError({ code: "NOT_FOUND" });
      const lines = await ctx.db
        .select()
        .from(feeTemplateLines)
        .where(eq(feeTemplateLines.templateId, template.id))
        .orderBy(
          asc(feeTemplateLines.displayOrder),
          asc(feeTemplateLines.createdAt),
        );
      return { template, lines };
    }),

  create: tenantProcedure
    .input(
      z.object({
        name: z.string().trim().min(1).max(80),
        description: z.string().trim().max(500).optional(),
        targetClassLevels: z.array(z.string().trim().min(1).max(40)).default([]),
        lines: z.array(lineSchema).min(1).max(50),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requireOwner(ctx.currentMembership.role);

      const [dupe] = await ctx.db
        .select({ id: feeTemplates.id })
        .from(feeTemplates)
        .where(
          and(
            eq(feeTemplates.institutionId, ctx.currentInstitution.id),
            eq(feeTemplates.name, input.name),
          ),
        )
        .limit(1);
      if (dupe) {
        throw new TRPCError({
          code: "CONFLICT",
          message: `A template named "${input.name}" already exists.`,
        });
      }

      return ctx.db.transaction(async (tx) => {
        const [created] = await tx
          .insert(feeTemplates)
          .values({
            institutionId: ctx.currentInstitution.id,
            name: input.name,
            description: input.description ?? null,
            targetClassLevels: input.targetClassLevels,
            createdByUserId: ctx.user.id,
          })
          .returning();
        if (!created)
          throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        await tx.insert(feeTemplateLines).values(
          input.lines.map((l, idx) => ({
            templateId: created.id,
            feeCategoryCode: l.feeCategoryCode.toUpperCase(),
            amount: l.amount.toFixed(2),
            dueDayOfMonth: l.dueDayOfMonth,
            finePerDay: l.finePerDay.toFixed(2),
            fineAfterDays: l.fineAfterDays,
            displayOrder: l.displayOrder ?? idx,
          })),
        );
        return created;
      });
    }),

  update: tenantProcedure
    .input(
      z.object({
        id: z.string().min(1),
        name: z.string().trim().min(1).max(80).optional(),
        description: z.string().trim().max(500).nullable().optional(),
        targetClassLevels: z.array(z.string().trim().min(1).max(40)).optional(),
        lines: z.array(lineSchema).min(1).max(50).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requireOwner(ctx.currentMembership.role);
      const template = await getTemplateInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!template) throw new TRPCError({ code: "NOT_FOUND" });

      if (input.name && input.name !== template.name) {
        const [dupe] = await ctx.db
          .select({ id: feeTemplates.id })
          .from(feeTemplates)
          .where(
            and(
              eq(feeTemplates.institutionId, ctx.currentInstitution.id),
              eq(feeTemplates.name, input.name),
            ),
          )
          .limit(1);
        if (dupe) {
          throw new TRPCError({
            code: "CONFLICT",
            message: `A template named "${input.name}" already exists.`,
          });
        }
      }

      return ctx.db.transaction(async (tx) => {
        const [updated] = await tx
          .update(feeTemplates)
          .set({
            ...(input.name !== undefined ? { name: input.name } : {}),
            ...(input.description !== undefined
              ? { description: input.description }
              : {}),
            ...(input.targetClassLevels !== undefined
              ? { targetClassLevels: input.targetClassLevels }
              : {}),
            updatedAt: new Date(),
          })
          .where(eq(feeTemplates.id, template.id))
          .returning();

        if (input.lines) {
          await tx
            .delete(feeTemplateLines)
            .where(eq(feeTemplateLines.templateId, template.id));
          await tx.insert(feeTemplateLines).values(
            input.lines.map((l, idx) => ({
              templateId: template.id,
              feeCategoryCode: l.feeCategoryCode.toUpperCase(),
              amount: l.amount.toFixed(2),
              dueDayOfMonth: l.dueDayOfMonth,
              finePerDay: l.finePerDay.toFixed(2),
              fineAfterDays: l.fineAfterDays,
              displayOrder: l.displayOrder ?? idx,
            })),
          );
        }
        return updated;
      });
    }),

  deactivate: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requireOwner(ctx.currentMembership.role);
      const template = await getTemplateInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!template) throw new TRPCError({ code: "NOT_FOUND" });
      const [updated] = await ctx.db
        .update(feeTemplates)
        .set({ isActive: false, updatedAt: new Date() })
        .where(eq(feeTemplates.id, template.id))
        .returning();
      return updated;
    }),

  activate: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requireOwner(ctx.currentMembership.role);
      const template = await getTemplateInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!template) throw new TRPCError({ code: "NOT_FOUND" });
      const [updated] = await ctx.db
        .update(feeTemplates)
        .set({ isActive: true, updatedAt: new Date() })
        .where(eq(feeTemplates.id, template.id))
        .returning();
      return updated;
    }),

  applyToClass: tenantProcedure
    .input(
      z.object({
        templateId: z.string().min(1),
        branchId: z.string().min(1),
        classId: z.string().min(1),
        academicYearId: z.string().min(1),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_fees");
      requireBranchScope(ctx.currentMembership.branchId, input.branchId);

      const template = await getTemplateInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.templateId,
      );
      if (!template) throw new TRPCError({ code: "NOT_FOUND" });

      const [branch] = await ctx.db
        .select({ id: branches.id, name: branches.name })
        .from(branches)
        .where(
          and(
            eq(branches.id, input.branchId),
            eq(branches.institutionId, ctx.currentInstitution.id),
          ),
        )
        .limit(1);
      if (!branch)
        throw new TRPCError({ code: "NOT_FOUND", message: "Branch not found." });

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
          code: "NOT_FOUND",
          message: "Class not found in that branch.",
        });

      const [year] = await ctx.db
        .select({ id: academicYears.id })
        .from(academicYears)
        .where(
          and(
            eq(academicYears.id, input.academicYearId),
            eq(academicYears.institutionId, ctx.currentInstitution.id),
          ),
        )
        .limit(1);
      if (!year)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Academic year not found.",
        });

      const lines = await ctx.db
        .select()
        .from(feeTemplateLines)
        .where(eq(feeTemplateLines.templateId, template.id))
        .orderBy(asc(feeTemplateLines.displayOrder));
      if (lines.length === 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Template has no fee lines.",
        });
      }

      const codes = lines.map((l) => l.feeCategoryCode);
      const branchCategories = await ctx.db
        .select()
        .from(feeCategories)
        .where(
          and(
            eq(feeCategories.branchId, input.branchId),
            inArray(feeCategories.code, codes),
          ),
        );
      const codeToCategoryId = new Map(
        branchCategories.map((c) => [c.code, c.id]),
      );
      const missing = codes.filter((c) => !codeToCategoryId.has(c));
      if (missing.length > 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `Branch '${branch.name}' is missing fee categories: ${missing.join(", ")}. Create them first under that branch's Fees → Setup.`,
        });
      }

      // Replace any existing structures for this class+year before inserting
      // template-derived ones — keeps "apply" idempotent.
      const result = await ctx.db.transaction(async (tx) => {
        await tx
          .delete(feeStructures)
          .where(
            and(
              eq(feeStructures.classId, input.classId),
              eq(feeStructures.academicYearId, input.academicYearId),
            ),
          );

        const inserts = lines.map((l) => ({
          classId: input.classId,
          feeCategoryId: codeToCategoryId.get(l.feeCategoryCode)!,
          academicYearId: input.academicYearId,
          amount: l.amount,
          dueDayOfMonth: l.dueDayOfMonth,
          finePerDay: l.finePerDay,
          fineAfterDays: l.fineAfterDays,
        }));
        await tx.insert(feeStructures).values(inserts);
        return { created: inserts.length };
      });

      await logAction({
        ctx,
        action: "feeTemplate.applied",
        entityType: "fee_template",
        entityId: template.id,
        entityLabel: template.name,
        branchId: input.branchId,
        details: {
          classId: input.classId,
          academicYearId: input.academicYearId,
          created: result.created,
        },
      });

      return result;
    }),
});
