// Academic terms router. Reads gate on view_students (anyone in the
// branch can see the term list — exam wizards, test list filters, etc.
// depend on it). Mutations require manage_students, matching the rest
// of the operational settings cards.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, asc, eq, isNull } from "drizzle-orm";
import { router, tenantProcedure } from "../trpc";
import { academicTerms } from "@/db/schema/academic-terms";
import { branches } from "@/db/schema/branches";
import { requirePermission, type Role } from "@/lib/permissions";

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

async function ensureTermInTenant(
  database: typeof import("@/db").db,
  institutionId: string,
  termId: string,
) {
  const [row] = await database
    .select({ term: academicTerms })
    .from(academicTerms)
    .innerJoin(branches, eq(branches.id, academicTerms.branchId))
    .where(
      and(
        eq(academicTerms.id, termId),
        eq(branches.institutionId, institutionId),
      ),
    )
    .limit(1);
  if (!row) throw new TRPCError({ code: "NOT_FOUND" });
  return row.term;
}

export const academicTermRouter = router({
  list: tenantProcedure
    .input(z.object({ branchId: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_students");
      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      return ctx.db
        .select()
        .from(academicTerms)
        .where(
          and(
            eq(academicTerms.branchId, input.branchId),
            isNull(academicTerms.deletedAt),
          ),
        )
        .orderBy(asc(academicTerms.displayOrder));
    }),

  create: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        name: z.string().trim().min(1).max(80),
        displayOrder: z.number().int().min(0).max(100).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");
      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      // If no order specified, place after the highest existing one so
      // it lands at the bottom of the list.
      let displayOrder = input.displayOrder;
      if (displayOrder === undefined) {
        const existing = await ctx.db
          .select({ displayOrder: academicTerms.displayOrder })
          .from(academicTerms)
          .where(
            and(
              eq(academicTerms.branchId, input.branchId),
              isNull(academicTerms.deletedAt),
            ),
          );
        displayOrder = existing.reduce((m, r) => Math.max(m, r.displayOrder), 0) + 1;
      }
      const [created] = await ctx.db
        .insert(academicTerms)
        .values({
          branchId: input.branchId,
          name: input.name,
          displayOrder,
        })
        .returning();
      return created;
    }),

  update: tenantProcedure
    .input(
      z.object({
        id: z.string().min(1),
        name: z.string().trim().min(1).max(80).optional(),
        displayOrder: z.number().int().min(0).max(100).optional(),
        isActive: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");
      await ensureTermInTenant(ctx.db, ctx.currentInstitution.id, input.id);
      const [updated] = await ctx.db
        .update(academicTerms)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.displayOrder !== undefined
            ? { displayOrder: input.displayOrder }
            : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          updatedAt: new Date(),
        })
        .where(eq(academicTerms.id, input.id))
        .returning();
      return updated;
    }),

  // Soft delete. Exams + class_tests pointing at this term will keep
  // their FK pointers (the FK is SET NULL on hard delete only); the
  // term just stops appearing in pickers and the settings list.
  delete: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");
      await ensureTermInTenant(ctx.db, ctx.currentInstitution.id, input.id);
      const [updated] = await ctx.db
        .update(academicTerms)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(eq(academicTerms.id, input.id))
        .returning();
      return updated;
    }),

  // Reassigns display_order for every supplied id in one go. Order in
  // the array is the new order — index 0 → display_order 1, etc. We
  // refuse if any id doesn't belong to this branch so a tampered call
  // can't yank a term out from under another tenant.
  reorder: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        orderedIds: z.array(z.string().min(1)).min(1),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");
      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      // Validate every id belongs to this branch.
      const ownRows = await ctx.db
        .select({ id: academicTerms.id })
        .from(academicTerms)
        .where(
          and(
            eq(academicTerms.branchId, input.branchId),
            isNull(academicTerms.deletedAt),
          ),
        );
      const owned = new Set(ownRows.map((r) => r.id));
      for (const id of input.orderedIds) {
        if (!owned.has(id))
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Term doesn't belong to this branch.",
          });
      }
      await ctx.db.transaction(async (tx) => {
        for (let i = 0; i < input.orderedIds.length; i++) {
          await tx
            .update(academicTerms)
            .set({ displayOrder: i + 1, updatedAt: new Date() })
            .where(eq(academicTerms.id, input.orderedIds[i]!));
        }
      });
      return { ok: true };
    }),
});
