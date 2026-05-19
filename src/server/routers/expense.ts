// Expense router. Branch reads gate on view_fees; branch writes
// (record / update / soft-delete / manage categories) gate on
// manage_fees — the strongest existing branch-finance permission, same
// as the fees/vouchers surface. Owner approve/reject gates on
// manage_institution so a branch can't approve its own pending row.
// The owner consolidated summary gates on manage_branches, matching the
// existing Compare / cross-branch surfaces.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  lte,
  sql,
} from "drizzle-orm";
import { router, tenantProcedure } from "../trpc";
import { branches } from "@/db/schema/branches";
import { institutions } from "@/db/schema/institutions";
import { users } from "@/db/schema/auth";
import {
  expenseCategories,
  expenses,
  expensePaymentMethodEnum,
  expenseStatusEnum,
} from "@/db/schema/accounts";
import { requirePermission, type Role } from "@/lib/permissions";
import { logAction } from "@/lib/audit";

const expensePaymentMethodZ = z.enum(
  expensePaymentMethodEnum.enumValues as [
    "cash",
    "bank_transfer",
    "cheque",
    "other",
  ],
);

const expenseStatusZ = z.enum(
  expenseStatusEnum.enumValues as [
    "recorded",
    "pending",
    "approved",
    "rejected",
  ],
);

async function ensureBranchInTenant(
  database: typeof import("@/db").db,
  institutionId: string,
  branchId: string,
): Promise<{ id: string; name: string }> {
  const [row] = await database
    .select({ id: branches.id, name: branches.name })
    .from(branches)
    .where(
      and(eq(branches.id, branchId), eq(branches.institutionId, institutionId)),
    )
    .limit(1);
  if (!row)
    throw new TRPCError({ code: "NOT_FOUND", message: "Branch not found." });
  return row;
}

async function getCategoryInTenant(
  database: typeof import("@/db").db,
  institutionId: string,
  categoryId: string,
) {
  const [row] = await database
    .select({ category: expenseCategories, branch: branches })
    .from(expenseCategories)
    .innerJoin(branches, eq(branches.id, expenseCategories.branchId))
    .where(
      and(
        eq(expenseCategories.id, categoryId),
        eq(branches.institutionId, institutionId),
      ),
    )
    .limit(1);
  return row ?? null;
}

async function getExpenseInTenant(
  database: typeof import("@/db").db,
  institutionId: string,
  expenseId: string,
) {
  const [row] = await database
    .select({ expense: expenses, branch: branches })
    .from(expenses)
    .innerJoin(branches, eq(branches.id, expenses.branchId))
    .where(
      and(
        eq(expenses.id, expenseId),
        eq(branches.institutionId, institutionId),
      ),
    )
    .limit(1);
  return row ?? null;
}

async function getApprovalRequired(
  database: typeof import("@/db").db,
  institutionId: string,
): Promise<boolean> {
  const [row] = await database
    .select({ flag: institutions.expensesApprovalRequired })
    .from(institutions)
    .where(eq(institutions.id, institutionId))
    .limit(1);
  return !!row?.flag;
}

export const expenseRouter = router({
  // -------- Categories --------
  categoryList: tenantProcedure
    .input(z.object({ branchId: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_fees");
      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      return ctx.db
        .select()
        .from(expenseCategories)
        .where(
          and(
            eq(expenseCategories.branchId, input.branchId),
            isNull(expenseCategories.deletedAt),
          ),
        )
        .orderBy(asc(expenseCategories.displayOrder));
    }),

  categoryCreate: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        name: z.string().trim().min(1).max(80),
        displayOrder: z.number().int().min(0).max(1000).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_fees");
      const branch = await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      let displayOrder = input.displayOrder;
      if (displayOrder === undefined) {
        const existing = await ctx.db
          .select({ displayOrder: expenseCategories.displayOrder })
          .from(expenseCategories)
          .where(
            and(
              eq(expenseCategories.branchId, input.branchId),
              isNull(expenseCategories.deletedAt),
            ),
          );
        displayOrder =
          existing.reduce((m, r) => Math.max(m, r.displayOrder), 0) + 1;
      }
      const [created] = await ctx.db
        .insert(expenseCategories)
        .values({
          branchId: input.branchId,
          name: input.name,
          displayOrder,
        })
        .returning();
      await logAction({
        ctx,
        action: "expense_category.create",
        entityType: "expense_category",
        entityId: created.id,
        entityLabel: created.name,
        branchId: branch.id,
      });
      return created;
    }),

  categoryUpdate: tenantProcedure
    .input(
      z.object({
        id: z.string().min(1),
        name: z.string().trim().min(1).max(80).optional(),
        displayOrder: z.number().int().min(0).max(1000).optional(),
        isActive: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_fees");
      const row = await getCategoryInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!row) throw new TRPCError({ code: "NOT_FOUND" });
      const [updated] = await ctx.db
        .update(expenseCategories)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.displayOrder !== undefined
            ? { displayOrder: input.displayOrder }
            : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          updatedAt: new Date(),
        })
        .where(eq(expenseCategories.id, input.id))
        .returning();
      return updated;
    }),

  categoryDelete: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_fees");
      const row = await getCategoryInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!row) throw new TRPCError({ code: "NOT_FOUND" });
      const [updated] = await ctx.db
        .update(expenseCategories)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(eq(expenseCategories.id, input.id))
        .returning();
      return updated;
    }),

  // -------- Expenses --------
  list: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        categoryId: z.string().optional(),
        dateFrom: z.string().optional(),
        dateTo: z.string().optional(),
        status: expenseStatusZ.optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_fees");
      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      const conditions = [
        eq(expenses.branchId, input.branchId),
        isNull(expenses.deletedAt),
      ];
      if (input.categoryId)
        conditions.push(eq(expenses.categoryId, input.categoryId));
      if (input.status) conditions.push(eq(expenses.status, input.status));
      if (input.dateFrom) conditions.push(gte(expenses.expenseDate, input.dateFrom));
      if (input.dateTo) conditions.push(lte(expenses.expenseDate, input.dateTo));
      return ctx.db
        .select({
          expense: expenses,
          category: { id: expenseCategories.id, name: expenseCategories.name },
        })
        .from(expenses)
        .innerJoin(
          expenseCategories,
          eq(expenseCategories.id, expenses.categoryId),
        )
        .where(and(...conditions))
        .orderBy(desc(expenses.expenseDate), desc(expenses.createdAt));
    }),

  byId: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_fees");
      const row = await getExpenseInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!row) throw new TRPCError({ code: "NOT_FOUND" });
      const [category] = await ctx.db
        .select()
        .from(expenseCategories)
        .where(eq(expenseCategories.id, row.expense.categoryId))
        .limit(1);
      return { expense: row.expense, category: category ?? null };
    }),

  create: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        categoryId: z.string().min(1),
        amount: z.number().positive(),
        expenseDate: z.string().min(1),
        vendor: z.string().trim().max(160).optional(),
        description: z.string().trim().max(2000).optional(),
        paymentMethod: expensePaymentMethodZ,
        referenceNo: z.string().trim().max(80).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_fees");
      const branch = await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      // Category must belong to this branch — defence against a tampered
      // call that points at another branch's category id.
      const catRow = await getCategoryInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.categoryId,
      );
      if (!catRow || catRow.category.branchId !== input.branchId)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Category not in this branch.",
        });
      const approvalRequired = await getApprovalRequired(
        ctx.db,
        ctx.currentInstitution.id,
      );
      const status: typeof expenses.$inferInsert.status = approvalRequired
        ? "pending"
        : "recorded";
      const [created] = await ctx.db
        .insert(expenses)
        .values({
          branchId: input.branchId,
          categoryId: input.categoryId,
          amount: input.amount.toFixed(2),
          expenseDate: input.expenseDate,
          vendor: input.vendor ?? null,
          description: input.description ?? null,
          paymentMethod: input.paymentMethod,
          referenceNo: input.referenceNo ?? null,
          status,
          createdByUserId: ctx.user.id,
        })
        .returning();
      await logAction({
        ctx,
        action:
          status === "pending" ? "expense.submitted" : "expense.recorded",
        entityType: "expense",
        entityId: created.id,
        entityLabel: catRow.category.name,
        branchId: branch.id,
        details: { amount: created.amount, status },
      });
      return created;
    }),

  update: tenantProcedure
    .input(
      z.object({
        id: z.string().min(1),
        categoryId: z.string().optional(),
        amount: z.number().positive().optional(),
        expenseDate: z.string().optional(),
        vendor: z.string().trim().max(160).nullable().optional(),
        description: z.string().trim().max(2000).nullable().optional(),
        paymentMethod: expensePaymentMethodZ.optional(),
        referenceNo: z.string().trim().max(80).nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_fees");
      const row = await getExpenseInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!row) throw new TRPCError({ code: "NOT_FOUND" });
      if (row.expense.status === "approved")
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Approved expenses can't be edited. Delete and re-record if needed.",
        });
      if (input.categoryId) {
        const catRow = await getCategoryInTenant(
          ctx.db,
          ctx.currentInstitution.id,
          input.categoryId,
        );
        if (!catRow || catRow.category.branchId !== row.expense.branchId)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Category not in this branch.",
          });
      }
      const [updated] = await ctx.db
        .update(expenses)
        .set({
          ...(input.categoryId !== undefined
            ? { categoryId: input.categoryId }
            : {}),
          ...(input.amount !== undefined
            ? { amount: input.amount.toFixed(2) }
            : {}),
          ...(input.expenseDate !== undefined
            ? { expenseDate: input.expenseDate }
            : {}),
          ...(input.vendor !== undefined ? { vendor: input.vendor } : {}),
          ...(input.description !== undefined
            ? { description: input.description }
            : {}),
          ...(input.paymentMethod !== undefined
            ? { paymentMethod: input.paymentMethod }
            : {}),
          ...(input.referenceNo !== undefined
            ? { referenceNo: input.referenceNo }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(expenses.id, input.id))
        .returning();
      return updated;
    }),

  delete: tenantProcedure
    .input(
      z.object({
        id: z.string().min(1),
        reason: z.string().trim().max(500).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_fees");
      const row = await getExpenseInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!row) throw new TRPCError({ code: "NOT_FOUND" });
      const [updated] = await ctx.db
        .update(expenses)
        .set({
          deletedAt: new Date(),
          deletedByUserId: ctx.user.id,
          deleteReason: input.reason ?? null,
          updatedAt: new Date(),
        })
        .where(eq(expenses.id, input.id))
        .returning();
      await logAction({
        ctx,
        action: "expense.deleted",
        entityType: "expense",
        entityId: row.expense.id,
        branchId: row.expense.branchId,
        details: { reason: input.reason ?? null },
      });
      return updated;
    }),

  // -------- Approval (owner) --------
  approve: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(
        ctx.currentMembership.role as Role,
        "manage_institution",
      );
      const row = await getExpenseInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!row) throw new TRPCError({ code: "NOT_FOUND" });
      if (row.expense.status !== "pending")
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Only pending expenses can be approved.",
        });
      const [updated] = await ctx.db
        .update(expenses)
        .set({
          status: "approved",
          approvedByUserId: ctx.user.id,
          approvedAt: new Date(),
          rejectionReason: null,
          updatedAt: new Date(),
        })
        .where(eq(expenses.id, input.id))
        .returning();
      await logAction({
        ctx,
        action: "expense.approved",
        entityType: "expense",
        entityId: row.expense.id,
        branchId: row.expense.branchId,
      });
      return updated;
    }),

  reject: tenantProcedure
    .input(
      z.object({
        id: z.string().min(1),
        reason: z.string().trim().min(1).max(500),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(
        ctx.currentMembership.role as Role,
        "manage_institution",
      );
      const row = await getExpenseInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!row) throw new TRPCError({ code: "NOT_FOUND" });
      if (row.expense.status !== "pending")
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Only pending expenses can be rejected.",
        });
      const [updated] = await ctx.db
        .update(expenses)
        .set({
          status: "rejected",
          approvedByUserId: ctx.user.id,
          approvedAt: new Date(),
          rejectionReason: input.reason,
          updatedAt: new Date(),
        })
        .where(eq(expenses.id, input.id))
        .returning();
      await logAction({
        ctx,
        action: "expense.rejected",
        entityType: "expense",
        entityId: row.expense.id,
        branchId: row.expense.branchId,
        details: { reason: input.reason },
      });
      return updated;
    }),

  // -------- Summary --------
  // Branch summary: totals by category for a date range. Includes only
  // non-rejected, non-soft-deleted expenses by default — adjustable via
  // statuses if needed.
  summary: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        dateFrom: z.string().min(1),
        dateTo: z.string().min(1),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_fees");
      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      const rows = await ctx.db
        .select({
          categoryId: expenses.categoryId,
          categoryName: expenseCategories.name,
          total: sql<string>`coalesce(sum(${expenses.amount}), 0)`,
          count: sql<number>`count(*)::int`,
        })
        .from(expenses)
        .innerJoin(
          expenseCategories,
          eq(expenseCategories.id, expenses.categoryId),
        )
        .where(
          and(
            eq(expenses.branchId, input.branchId),
            isNull(expenses.deletedAt),
            inArray(expenses.status, ["recorded", "approved", "pending"]),
            gte(expenses.expenseDate, input.dateFrom),
            lte(expenses.expenseDate, input.dateTo),
          ),
        )
        .groupBy(expenses.categoryId, expenseCategories.name);
      const grandTotal = rows.reduce(
        (acc, r) => acc + Number(r.total),
        0,
      );
      return {
        rows: rows.map((r) => ({
          categoryId: r.categoryId,
          categoryName: r.categoryName,
          total: r.total,
          count: r.count,
        })),
        grandTotal: grandTotal.toFixed(2),
      };
    }),

  // Owner consolidated: same shape but keyed by branch instead of
  // category. Owner-only via manage_branches (matches the Compare
  // surface).
  ownerSummary: tenantProcedure
    .input(
      z.object({
        dateFrom: z.string().min(1),
        dateTo: z.string().min(1),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(
        ctx.currentMembership.role as Role,
        "manage_branches",
      );
      const rows = await ctx.db
        .select({
          branchId: expenses.branchId,
          branchName: branches.name,
          total: sql<string>`coalesce(sum(${expenses.amount}), 0)`,
          count: sql<number>`count(*)::int`,
        })
        .from(expenses)
        .innerJoin(branches, eq(branches.id, expenses.branchId))
        .where(
          and(
            eq(branches.institutionId, ctx.currentInstitution.id),
            isNull(expenses.deletedAt),
            inArray(expenses.status, ["recorded", "approved", "pending"]),
            gte(expenses.expenseDate, input.dateFrom),
            lte(expenses.expenseDate, input.dateTo),
          ),
        )
        .groupBy(expenses.branchId, branches.name)
        .orderBy(asc(branches.name));
      const grandTotal = rows.reduce(
        (acc, r) => acc + Number(r.total),
        0,
      );
      return {
        rows: rows.map((r) => ({
          branchId: r.branchId,
          branchName: r.branchName,
          total: r.total,
          count: r.count,
        })),
        grandTotal: grandTotal.toFixed(2),
      };
    }),

  // -------- Institution setting --------
  approvalSetting: tenantProcedure.query(async ({ ctx }) => {
    requirePermission(ctx.currentMembership.role as Role, "view_fees");
    const [row] = await ctx.db
      .select({ flag: institutions.expensesApprovalRequired })
      .from(institutions)
      .where(eq(institutions.id, ctx.currentInstitution.id))
      .limit(1);
    return { expensesApprovalRequired: !!row?.flag };
  }),

  setApprovalSetting: tenantProcedure
    .input(z.object({ expensesApprovalRequired: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(
        ctx.currentMembership.role as Role,
        "manage_institution",
      );
      await ctx.db
        .update(institutions)
        .set({
          expensesApprovalRequired: input.expensesApprovalRequired,
          updatedAt: new Date(),
        })
        .where(eq(institutions.id, ctx.currentInstitution.id));
      await logAction({
        ctx,
        action: "institution.expense_approval_setting",
        entityType: "institution",
        entityId: ctx.currentInstitution.id,
        details: { value: input.expensesApprovalRequired },
      });
      return { ok: true };
    }),

  // Surface pending expenses across all branches (owner inbox).
  pendingForOwner: tenantProcedure.query(async ({ ctx }) => {
    requirePermission(
      ctx.currentMembership.role as Role,
      "manage_institution",
    );
    return ctx.db
      .select({
        expense: expenses,
        category: { id: expenseCategories.id, name: expenseCategories.name },
        branch: { id: branches.id, name: branches.name },
        createdBy: { id: users.id, email: users.email },
      })
      .from(expenses)
      .innerJoin(branches, eq(branches.id, expenses.branchId))
      .innerJoin(
        expenseCategories,
        eq(expenseCategories.id, expenses.categoryId),
      )
      .leftJoin(users, eq(users.id, expenses.createdByUserId))
      .where(
        and(
          eq(branches.institutionId, ctx.currentInstitution.id),
          eq(expenses.status, "pending"),
          isNull(expenses.deletedAt),
        ),
      )
      .orderBy(desc(expenses.createdAt));
  }),
});
