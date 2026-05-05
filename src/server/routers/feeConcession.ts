// Fee concession router. Concessions are institution-wide (a sibling
// discount applies whether the kids are at the same campus or not). The
// auto-apply logic for siblings is wired here; other auto-apply rules
// (staff_child, scholarship) need application-side data we don't yet
// have, so they're currently no-ops past the schema field.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, asc, eq } from "drizzle-orm";
import { router, tenantProcedure } from "../trpc";
import { branches } from "@/db/schema/branches";
import {
  feeConcessions,
  studentConcessions,
} from "@/db/schema/fees";
import { students } from "@/db/schema/people";
import { requirePermission, type Role } from "@/lib/permissions";
import { detectSiblings } from "@/lib/student-helpers";

const typeEnum = z.enum(["sibling", "scholarship", "staff_child", "custom"]);
const discountTypeEnum = z.enum(["percentage", "fixed_amount"]);

async function getConcessionInTenant(
  database: typeof import("@/db").db,
  institutionId: string,
  concessionId: string,
) {
  const [row] = await database
    .select()
    .from(feeConcessions)
    .where(
      and(
        eq(feeConcessions.id, concessionId),
        eq(feeConcessions.institutionId, institutionId),
      ),
    )
    .limit(1);
  return row ?? null;
}

async function ensureStudentInTenant(
  database: typeof import("@/db").db,
  institutionId: string,
  studentId: string,
): Promise<void> {
  const [row] = await database
    .select({ id: students.id })
    .from(students)
    .innerJoin(branches, eq(branches.id, students.branchId))
    .where(
      and(
        eq(students.id, studentId),
        eq(branches.institutionId, institutionId),
      ),
    )
    .limit(1);
  if (!row)
    throw new TRPCError({ code: "NOT_FOUND", message: "Student not found." });
}

export const feeConcessionRouter = router({
  list: tenantProcedure
    .input(
      z
        .object({ includeInactive: z.boolean().default(false) })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_fees");

      const conditions = [
        eq(feeConcessions.institutionId, ctx.currentInstitution.id),
      ];
      if (!(input?.includeInactive ?? false))
        conditions.push(eq(feeConcessions.isActive, true));

      return ctx.db
        .select()
        .from(feeConcessions)
        .where(and(...conditions))
        .orderBy(asc(feeConcessions.name));
    }),

  getById: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_fees");

      const found = await getConcessionInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });
      return found;
    }),

  create: tenantProcedure
    .input(
      z.object({
        name: z.string().trim().min(1).max(120),
        type: typeEnum,
        discountType: discountTypeEnum,
        discountValue: z.number().nonnegative().max(99_999_999),
        appliesToCategories: z.array(z.string().trim().min(1).max(40)).optional(),
        isAutoApply: z.boolean().optional(),
        criteriaJson: z.string().trim().max(2000).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_fees");

      if (input.discountType === "percentage" && input.discountValue > 100) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Percentage discount can't exceed 100%.",
        });
      }
      if (input.criteriaJson) {
        try {
          JSON.parse(input.criteriaJson);
        } catch {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "criteriaJson must be valid JSON.",
          });
        }
      }

      const [created] = await ctx.db
        .insert(feeConcessions)
        .values({
          institutionId: ctx.currentInstitution.id,
          name: input.name,
          type: input.type,
          discountType: input.discountType,
          discountValue: input.discountValue.toFixed(2),
          appliesToCategories: (input.appliesToCategories ?? []).map((c) =>
            c.toUpperCase(),
          ),
          isAutoApply: input.isAutoApply ?? false,
          criteriaJson: input.criteriaJson ?? null,
        })
        .returning();
      return created;
    }),

  update: tenantProcedure
    .input(
      z.object({
        id: z.string().min(1),
        name: z.string().trim().min(1).max(120).optional(),
        type: typeEnum.optional(),
        discountType: discountTypeEnum.optional(),
        discountValue: z.number().nonnegative().max(99_999_999).optional(),
        appliesToCategories: z
          .array(z.string().trim().min(1).max(40))
          .nullable()
          .optional(),
        isAutoApply: z.boolean().optional(),
        criteriaJson: z.string().trim().max(2000).nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_fees");

      const found = await getConcessionInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      const nextDiscountType = input.discountType ?? found.discountType;
      const nextDiscountValue =
        input.discountValue ?? Number(found.discountValue);
      if (nextDiscountType === "percentage" && nextDiscountValue > 100) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Percentage discount can't exceed 100%.",
        });
      }
      if (input.criteriaJson) {
        try {
          JSON.parse(input.criteriaJson);
        } catch {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "criteriaJson must be valid JSON.",
          });
        }
      }

      const [updated] = await ctx.db
        .update(feeConcessions)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.type !== undefined ? { type: input.type } : {}),
          ...(input.discountType !== undefined
            ? { discountType: input.discountType }
            : {}),
          ...(input.discountValue !== undefined
            ? { discountValue: input.discountValue.toFixed(2) }
            : {}),
          ...(input.appliesToCategories !== undefined
            ? {
                appliesToCategories: (input.appliesToCategories ?? []).map((c) =>
                  c.toUpperCase(),
                ),
              }
            : {}),
          ...(input.isAutoApply !== undefined
            ? { isAutoApply: input.isAutoApply }
            : {}),
          ...(input.criteriaJson !== undefined
            ? { criteriaJson: input.criteriaJson }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(feeConcessions.id, input.id))
        .returning();
      return updated;
    }),

  deactivate: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_fees");

      const found = await getConcessionInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      const [updated] = await ctx.db
        .update(feeConcessions)
        .set({ isActive: false, updatedAt: new Date() })
        .where(eq(feeConcessions.id, input.id))
        .returning();
      return updated;
    }),

  activate: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_fees");

      const found = await getConcessionInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      const [updated] = await ctx.db
        .update(feeConcessions)
        .set({ isActive: true, updatedAt: new Date() })
        .where(eq(feeConcessions.id, input.id))
        .returning();
      return updated;
    }),

  applyToStudent: tenantProcedure
    .input(
      z.object({
        studentId: z.string().min(1),
        concessionId: z.string().min(1),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_fees");

      await ensureStudentInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.studentId,
      );
      const concession = await getConcessionInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.concessionId,
      );
      if (!concession) throw new TRPCError({ code: "NOT_FOUND" });

      const [existing] = await ctx.db
        .select()
        .from(studentConcessions)
        .where(
          and(
            eq(studentConcessions.studentId, input.studentId),
            eq(studentConcessions.concessionId, input.concessionId),
          ),
        )
        .limit(1);
      if (existing) {
        if (existing.isActive) {
          throw new TRPCError({
            code: "CONFLICT",
            message: "This concession is already active for the student.",
          });
        }
        // Re-activate a soft-removed link.
        const [updated] = await ctx.db
          .update(studentConcessions)
          .set({
            isActive: true,
            appliedByUserId: ctx.user.id,
            appliedAt: new Date(),
          })
          .where(eq(studentConcessions.id, existing.id))
          .returning();
        return updated;
      }

      const [created] = await ctx.db
        .insert(studentConcessions)
        .values({
          studentId: input.studentId,
          concessionId: input.concessionId,
          appliedByUserId: ctx.user.id,
          isActive: true,
        })
        .returning();
      return created;
    }),

  removeFromStudent: tenantProcedure
    .input(
      z.object({
        studentId: z.string().min(1),
        concessionId: z.string().min(1),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_fees");

      await ensureStudentInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.studentId,
      );

      const [existing] = await ctx.db
        .select()
        .from(studentConcessions)
        .where(
          and(
            eq(studentConcessions.studentId, input.studentId),
            eq(studentConcessions.concessionId, input.concessionId),
          ),
        )
        .limit(1);
      if (!existing) throw new TRPCError({ code: "NOT_FOUND" });

      const [updated] = await ctx.db
        .update(studentConcessions)
        .set({ isActive: false })
        .where(eq(studentConcessions.id, existing.id))
        .returning();
      return updated;
    }),

  listForStudent: tenantProcedure
    .input(
      z.object({
        studentId: z.string().min(1),
        activeOnly: z.boolean().default(true),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_fees");

      await ensureStudentInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.studentId,
      );

      const conditions = [eq(studentConcessions.studentId, input.studentId)];
      if (input.activeOnly)
        conditions.push(eq(studentConcessions.isActive, true));

      return ctx.db
        .select({
          link: studentConcessions,
          concession: feeConcessions,
        })
        .from(studentConcessions)
        .innerJoin(
          feeConcessions,
          eq(feeConcessions.id, studentConcessions.concessionId),
        )
        .where(and(...conditions))
        .orderBy(asc(feeConcessions.name));
    }),

  // Auto-apply sibling concessions. Looks for active sibling-type
  // concessions with is_auto_apply=true; if any sibling is already
  // enrolled in this institution, applies the concession to the named
  // student. Idempotent — re-running on a student who already has it is
  // a no-op. Returns whether anything was applied.
  autoApplySiblings: tenantProcedure
    .input(z.object({ studentId: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_fees");

      await ensureStudentInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.studentId,
      );

      const siblingIds = await detectSiblings(ctx.db, input.studentId);
      // Spec: applied to "the 2nd+ child enrolled" — so we need at least
      // one existing sibling for this student to qualify.
      if (siblingIds.length === 0) {
        return { applied: false, count: 0 };
      }

      const eligible = await ctx.db
        .select()
        .from(feeConcessions)
        .where(
          and(
            eq(feeConcessions.institutionId, ctx.currentInstitution.id),
            eq(feeConcessions.type, "sibling"),
            eq(feeConcessions.isAutoApply, true),
            eq(feeConcessions.isActive, true),
          ),
        );
      if (eligible.length === 0) {
        return { applied: false, count: 0 };
      }

      let applied = 0;
      await ctx.db.transaction(async (tx) => {
        for (const c of eligible) {
          const [existing] = await tx
            .select()
            .from(studentConcessions)
            .where(
              and(
                eq(studentConcessions.studentId, input.studentId),
                eq(studentConcessions.concessionId, c.id),
              ),
            )
            .limit(1);
          if (existing) {
            if (!existing.isActive) {
              await tx
                .update(studentConcessions)
                .set({
                  isActive: true,
                  appliedByUserId: ctx.user.id,
                  appliedAt: new Date(),
                })
                .where(eq(studentConcessions.id, existing.id));
              applied += 1;
            }
            continue;
          }
          await tx.insert(studentConcessions).values({
            studentId: input.studentId,
            concessionId: c.id,
            appliedByUserId: ctx.user.id,
            isActive: true,
          });
          applied += 1;
        }
      });

      return { applied: applied > 0, count: applied };
    }),
});
