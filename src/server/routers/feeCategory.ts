// Fee category router. Fee categories are branch-scoped — different
// campuses might charge different things. Reads require view_fees;
// mutations require manage_fees.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, asc, eq } from "drizzle-orm";
import { router, tenantProcedure } from "../trpc";
import { branches } from "@/db/schema/branches";
import { feeCategories } from "@/db/schema/fees";
import { requirePermission, type Role } from "@/lib/permissions";

const categoryTypeEnum = z.enum(["monthly", "one_time", "term", "annual"]);

const codeSchema = z
  .string()
  .trim()
  .min(2)
  .max(40)
  .regex(/^[A-Z0-9_]+$/, "Uppercase letters, digits, underscore only");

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

async function getCategoryInTenant(
  database: typeof import("@/db").db,
  institutionId: string,
  categoryId: string,
) {
  const [row] = await database
    .select({ category: feeCategories, branch: branches })
    .from(feeCategories)
    .innerJoin(branches, eq(branches.id, feeCategories.branchId))
    .where(
      and(
        eq(feeCategories.id, categoryId),
        eq(branches.institutionId, institutionId),
      ),
    )
    .limit(1);
  return row ?? null;
}

export const feeCategoryRouter = router({
  list: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        includeInactive: z.boolean().default(false),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_fees");

      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );

      const conditions = [eq(feeCategories.branchId, input.branchId)];
      if (!input.includeInactive)
        conditions.push(eq(feeCategories.isActive, true));

      return ctx.db
        .select()
        .from(feeCategories)
        .where(and(...conditions))
        .orderBy(asc(feeCategories.displayOrder), asc(feeCategories.name));
    }),

  getById: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_fees");

      const found = await getCategoryInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });
      return found.category;
    }),

  create: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        name: z.string().trim().min(1).max(80),
        code: codeSchema,
        type: categoryTypeEnum,
        defaultAmount: z.number().nonnegative().max(99_999_999).optional(),
        displayOrder: z.number().int().min(0).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_fees");

      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );

      const code = input.code.toUpperCase();
      const [dupe] = await ctx.db
        .select({ id: feeCategories.id })
        .from(feeCategories)
        .where(
          and(
            eq(feeCategories.branchId, input.branchId),
            eq(feeCategories.code, code),
          ),
        )
        .limit(1);
      if (dupe) {
        throw new TRPCError({
          code: "CONFLICT",
          message: `A fee category with code "${code}" already exists in this branch.`,
        });
      }

      const [created] = await ctx.db
        .insert(feeCategories)
        .values({
          branchId: input.branchId,
          name: input.name,
          code,
          type: input.type,
          defaultAmount:
            input.defaultAmount !== undefined
              ? input.defaultAmount.toFixed(2)
              : null,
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
        type: categoryTypeEnum.optional(),
        defaultAmount: z.number().nonnegative().max(99_999_999).nullable().optional(),
        displayOrder: z.number().int().min(0).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_fees");

      const found = await getCategoryInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      if (input.code) {
        const code = input.code.toUpperCase();
        if (code !== found.category.code) {
          const [dupe] = await ctx.db
            .select({ id: feeCategories.id })
            .from(feeCategories)
            .where(
              and(
                eq(feeCategories.branchId, found.category.branchId),
                eq(feeCategories.code, code),
              ),
            )
            .limit(1);
          if (dupe) {
            throw new TRPCError({
              code: "CONFLICT",
              message: `Code "${code}" already exists in this branch.`,
            });
          }
        }
      }

      const amount =
        input.defaultAmount === undefined
          ? undefined
          : input.defaultAmount === null
            ? null
            : input.defaultAmount.toFixed(2);

      const [updated] = await ctx.db
        .update(feeCategories)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.code !== undefined
            ? { code: input.code.toUpperCase() }
            : {}),
          ...(input.type !== undefined ? { type: input.type } : {}),
          ...(amount !== undefined ? { defaultAmount: amount } : {}),
          ...(input.displayOrder !== undefined
            ? { displayOrder: input.displayOrder }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(feeCategories.id, input.id))
        .returning();
      return updated;
    }),

  deactivate: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_fees");

      const found = await getCategoryInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      const [updated] = await ctx.db
        .update(feeCategories)
        .set({ isActive: false, updatedAt: new Date() })
        .where(eq(feeCategories.id, input.id))
        .returning();
      return updated;
    }),

  activate: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_fees");

      const found = await getCategoryInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      const [updated] = await ctx.db
        .update(feeCategories)
        .set({ isActive: true, updatedAt: new Date() })
        .where(eq(feeCategories.id, input.id))
        .returning();
      return updated;
    }),

  // Bulk reorder. Input is the new order; we set display_order = index for
  // each. Categories not in the list are left alone.
  reorder: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        orderedIds: z.array(z.string().min(1)).min(1).max(200),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_fees");

      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );

      // Confirm all IDs belong to this branch — refusal is safer than a
      // silent partial reorder.
      const owned = await ctx.db
        .select({ id: feeCategories.id })
        .from(feeCategories)
        .where(eq(feeCategories.branchId, input.branchId));
      const ownedSet = new Set(owned.map((r) => r.id));
      for (const id of input.orderedIds) {
        if (!ownedSet.has(id)) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Reorder list contains a category from another branch.",
          });
        }
      }

      await ctx.db.transaction(async (tx) => {
        for (let i = 0; i < input.orderedIds.length; i++) {
          await tx
            .update(feeCategories)
            .set({ displayOrder: i, updatedAt: new Date() })
            .where(eq(feeCategories.id, input.orderedIds[i]));
        }
      });
      return { ok: true };
    }),
});
