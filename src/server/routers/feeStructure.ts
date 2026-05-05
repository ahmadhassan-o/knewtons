// Fee structure router. Per-class amounts for a category in a given
// academic year. Reads need view_fees; mutations need manage_fees. The
// active academic year is the default when no year is supplied.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq } from "drizzle-orm";
import { router, tenantProcedure } from "../trpc";
import { branches } from "@/db/schema/branches";
import { classes } from "@/db/schema/classes";
import { academicYears } from "@/db/schema/academics";
import { feeCategories, feeStructures } from "@/db/schema/fees";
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

async function getClassInTenant(
  database: typeof import("@/db").db,
  institutionId: string,
  classId: string,
) {
  const [row] = await database
    .select({ class: classes, branch: branches })
    .from(classes)
    .innerJoin(branches, eq(branches.id, classes.branchId))
    .where(
      and(
        eq(classes.id, classId),
        eq(branches.institutionId, institutionId),
      ),
    )
    .limit(1);
  return row ?? null;
}

async function resolveActiveYear(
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
      message: "No active academic year configured.",
    });
  }
  return row.id;
}

const itemSchema = z.object({
  feeCategoryId: z.string().min(1),
  amount: z.number().nonnegative().max(99_999_999),
  dueDayOfMonth: z.number().int().min(1).max(31).optional(),
  finePerDay: z.number().nonnegative().max(99_999_999).optional(),
  fineAfterDays: z.number().int().min(0).max(365).optional(),
  fineMaxAmount: z.number().nonnegative().max(99_999_999).optional(),
});

export const feeStructureRouter = router({
  listForBranch: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        academicYearId: z.string().min(1).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_fees");

      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );

      const yearId =
        input.academicYearId ??
        (await resolveActiveYear(ctx.db, ctx.currentInstitution.id));

      const rows = await ctx.db
        .select({
          structure: feeStructures,
          class: classes,
          category: feeCategories,
        })
        .from(feeStructures)
        .innerJoin(classes, eq(classes.id, feeStructures.classId))
        .innerJoin(
          feeCategories,
          eq(feeCategories.id, feeStructures.feeCategoryId),
        )
        .where(
          and(
            eq(classes.branchId, input.branchId),
            eq(feeStructures.academicYearId, yearId),
          ),
        )
        .orderBy(asc(classes.displayOrder), asc(feeCategories.displayOrder));

      return { yearId, rows };
    }),

  listForClass: tenantProcedure
    .input(
      z.object({
        classId: z.string().min(1),
        academicYearId: z.string().min(1).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_fees");

      const found = await getClassInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.classId,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      const yearId =
        input.academicYearId ??
        (await resolveActiveYear(ctx.db, ctx.currentInstitution.id));

      const rows = await ctx.db
        .select({ structure: feeStructures, category: feeCategories })
        .from(feeStructures)
        .innerJoin(
          feeCategories,
          eq(feeCategories.id, feeStructures.feeCategoryId),
        )
        .where(
          and(
            eq(feeStructures.classId, input.classId),
            eq(feeStructures.academicYearId, yearId),
          ),
        )
        .orderBy(asc(feeCategories.displayOrder), asc(feeCategories.name));

      return { yearId, rows };
    }),

  // Replace the per-class fee structure for a year. Items in the input
  // are upserted; rows for that (class, year) NOT in the input get
  // removed. Restrict-on-delete on fee_category_id keeps us safe — if a
  // structure is referenced by anything (e.g. a generated voucher in 9b)
  // the delete fails and the whole transaction rolls back.
  setForClass: tenantProcedure
    .input(
      z.object({
        classId: z.string().min(1),
        academicYearId: z.string().min(1),
        items: z.array(itemSchema).max(50),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_fees");

      const found = await getClassInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.classId,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      // Confirm every category belongs to the same branch as the class.
      const categoryIds = input.items.map((i) => i.feeCategoryId);
      if (categoryIds.length > 0) {
        const cats = await ctx.db
          .select({ id: feeCategories.id, branchId: feeCategories.branchId })
          .from(feeCategories)
          .where(eq(feeCategories.branchId, found.class.branchId));
        const validIds = new Set(cats.map((c) => c.id));
        for (const cid of categoryIds) {
          if (!validIds.has(cid)) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "Category does not belong to this branch.",
            });
          }
        }
      }

      const incomingIds = new Set(categoryIds);

      await ctx.db.transaction(async (tx) => {
        const existing = await tx
          .select()
          .from(feeStructures)
          .where(
            and(
              eq(feeStructures.classId, input.classId),
              eq(feeStructures.academicYearId, input.academicYearId),
            ),
          );
        const existingByCat = new Map(
          existing.map((r) => [r.feeCategoryId, r]),
        );

        // Delete rows that aren't in the new list.
        for (const row of existing) {
          if (!incomingIds.has(row.feeCategoryId)) {
            await tx.delete(feeStructures).where(eq(feeStructures.id, row.id));
          }
        }

        // Upsert each input item.
        for (const item of input.items) {
          const dueDay = item.dueDayOfMonth ?? 10;
          const finePerDay = (item.finePerDay ?? 0).toFixed(2);
          const fineAfterDays = item.fineAfterDays ?? 7;
          const fineMaxAmount =
            item.fineMaxAmount !== undefined
              ? item.fineMaxAmount.toFixed(2)
              : null;
          const amount = item.amount.toFixed(2);

          const prior = existingByCat.get(item.feeCategoryId);
          if (prior) {
            await tx
              .update(feeStructures)
              .set({
                amount,
                dueDayOfMonth: dueDay,
                finePerDay,
                fineAfterDays,
                fineMaxAmount,
                isActive: true,
                updatedAt: new Date(),
              })
              .where(eq(feeStructures.id, prior.id));
          } else {
            await tx.insert(feeStructures).values({
              classId: input.classId,
              feeCategoryId: item.feeCategoryId,
              academicYearId: input.academicYearId,
              amount,
              dueDayOfMonth: dueDay,
              finePerDay,
              fineAfterDays,
              fineMaxAmount,
              isActive: true,
            });
          }
        }
      });

      return { ok: true };
    }),

  // Copy all active fee structures from one class to another for the same
  // academic year. Existing target structures for any of the source's
  // categories get overwritten — that matches the user's mental model
  // ("copy means use the source's numbers").
  copyFromClass: tenantProcedure
    .input(
      z.object({
        sourceClassId: z.string().min(1),
        targetClassId: z.string().min(1),
        academicYearId: z.string().min(1),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_fees");

      const source = await getClassInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.sourceClassId,
      );
      const target = await getClassInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.targetClassId,
      );
      if (!source || !target) throw new TRPCError({ code: "NOT_FOUND" });
      if (source.class.branchId !== target.class.branchId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Source and target classes must be in the same branch.",
        });
      }

      const sourceRows = await ctx.db
        .select()
        .from(feeStructures)
        .where(
          and(
            eq(feeStructures.classId, input.sourceClassId),
            eq(feeStructures.academicYearId, input.academicYearId),
            eq(feeStructures.isActive, true),
          ),
        );

      const result = await ctx.db.transaction(async (tx) => {
        let copied = 0;
        for (const row of sourceRows) {
          // Upsert per (target, category, year).
          const [prior] = await tx
            .select({ id: feeStructures.id })
            .from(feeStructures)
            .where(
              and(
                eq(feeStructures.classId, input.targetClassId),
                eq(feeStructures.feeCategoryId, row.feeCategoryId),
                eq(feeStructures.academicYearId, input.academicYearId),
              ),
            )
            .limit(1);
          if (prior) {
            await tx
              .update(feeStructures)
              .set({
                amount: row.amount,
                dueDayOfMonth: row.dueDayOfMonth,
                finePerDay: row.finePerDay,
                fineAfterDays: row.fineAfterDays,
                fineMaxAmount: row.fineMaxAmount,
                isActive: true,
                updatedAt: new Date(),
              })
              .where(eq(feeStructures.id, prior.id));
          } else {
            await tx.insert(feeStructures).values({
              classId: input.targetClassId,
              feeCategoryId: row.feeCategoryId,
              academicYearId: input.academicYearId,
              amount: row.amount,
              dueDayOfMonth: row.dueDayOfMonth,
              finePerDay: row.finePerDay,
              fineAfterDays: row.fineAfterDays,
              fineMaxAmount: row.fineMaxAmount,
              isActive: true,
            });
          }
          copied += 1;
        }
        return copied;
      });
      return { copied: result };
    }),

  // Same as copyFromClass but cross-year: copies the same class's prior
  // year structure into a target year (typically the new active year).
  copyFromPreviousYear: tenantProcedure
    .input(
      z.object({
        classId: z.string().min(1),
        sourceAcademicYearId: z.string().min(1),
        targetAcademicYearId: z.string().min(1),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_fees");

      const found = await getClassInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.classId,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });
      if (input.sourceAcademicYearId === input.targetAcademicYearId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Source and target year must differ.",
        });
      }

      const sourceRows = await ctx.db
        .select()
        .from(feeStructures)
        .where(
          and(
            eq(feeStructures.classId, input.classId),
            eq(feeStructures.academicYearId, input.sourceAcademicYearId),
            eq(feeStructures.isActive, true),
          ),
        );

      const result = await ctx.db.transaction(async (tx) => {
        let copied = 0;
        for (const row of sourceRows) {
          const [prior] = await tx
            .select({ id: feeStructures.id })
            .from(feeStructures)
            .where(
              and(
                eq(feeStructures.classId, input.classId),
                eq(feeStructures.feeCategoryId, row.feeCategoryId),
                eq(feeStructures.academicYearId, input.targetAcademicYearId),
              ),
            )
            .limit(1);
          if (prior) {
            await tx
              .update(feeStructures)
              .set({
                amount: row.amount,
                dueDayOfMonth: row.dueDayOfMonth,
                finePerDay: row.finePerDay,
                fineAfterDays: row.fineAfterDays,
                fineMaxAmount: row.fineMaxAmount,
                isActive: true,
                updatedAt: new Date(),
              })
              .where(eq(feeStructures.id, prior.id));
          } else {
            await tx.insert(feeStructures).values({
              classId: input.classId,
              feeCategoryId: row.feeCategoryId,
              academicYearId: input.targetAcademicYearId,
              amount: row.amount,
              dueDayOfMonth: row.dueDayOfMonth,
              finePerDay: row.finePerDay,
              fineAfterDays: row.fineAfterDays,
              fineMaxAmount: row.fineMaxAmount,
              isActive: true,
            });
          }
          copied += 1;
        }
        return copied;
      });
      return { copied: result };
    }),

  deactivate: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_fees");

      const [row] = await ctx.db
        .select({ structure: feeStructures, branchId: classes.branchId })
        .from(feeStructures)
        .innerJoin(classes, eq(classes.id, feeStructures.classId))
        .innerJoin(branches, eq(branches.id, classes.branchId))
        .where(
          and(
            eq(feeStructures.id, input.id),
            eq(branches.institutionId, ctx.currentInstitution.id),
          ),
        )
        .limit(1);
      if (!row) throw new TRPCError({ code: "NOT_FOUND" });

      const [updated] = await ctx.db
        .update(feeStructures)
        .set({ isActive: false, updatedAt: new Date() })
        .where(eq(feeStructures.id, input.id))
        .returning();
      return updated;
    }),
});
