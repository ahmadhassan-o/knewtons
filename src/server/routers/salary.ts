// Salary + advances + payslip generation. Branch reads gate on
// view_fees; branch writes (structures, advances, generation, mark-paid)
// gate on manage_fees. Owner cross-branch summary gates on
// manage_branches. No invented permissions — strict per the locked
// decisions.
//
// Idempotency contract for generateMonth:
//   - One payslip row per (staff, pay_month) enforced by the unique
//     index salary_payments_staff_month_uniq.
//   - status='paid' rows are LOCKED — the generator skips them entirely.
//   - status='unpaid' rows are UPDATED in place with a fresh
//     components_snapshot + recomputed totals.
//   - Advance remaining is NOT decremented on generate. It ticks down
//     only when a payslip transitions to 'paid' via markPaid /
//     bulkMarkPaid. This keeps regenerate truly idempotent without
//     having to track per-payslip advance allocations. The UI shows the
//     pending-deduction next to remaining so operators understand the
//     accounting state.
//
// Staff attendance does not exist in this app. attendance_deduction is
// always 0; if structure.attendance_linked is true the UI surfaces the
// "no staff attendance source — adjust manually" note. The
// `attendance_linked` flag stays as forward-looking infrastructure.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNull,
  lte,
  sql,
} from "drizzle-orm";
import { router, tenantProcedure } from "../trpc";
import { branches } from "@/db/schema/branches";
import { staff } from "@/db/schema/people";
import {
  salaryComponentKindEnum,
  salaryPaymentStatusEnum,
  salaryPayments,
  staffAdvanceStatusEnum,
  staffAdvances,
  staffSalaryComponents,
  staffSalaryStructures,
  type SalaryPayment,
} from "@/db/schema/accounts";
import { requirePermission, type Role } from "@/lib/permissions";
import { logAction } from "@/lib/audit";

const payMonthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Expected YYYY-MM");

const componentKindZ = z.enum(
  salaryComponentKindEnum.enumValues as ["allowance", "deduction"],
);

const advanceStatusZ = z.enum(
  staffAdvanceStatusEnum.enumValues as ["active", "cleared", "cancelled"],
);

const paymentStatusZ = z.enum(
  salaryPaymentStatusEnum.enumValues as ["unpaid", "paid"],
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

async function getStaffInTenant(
  database: typeof import("@/db").db,
  institutionId: string,
  staffId: string,
) {
  const [row] = await database
    .select({ staff })
    .from(staff)
    .where(
      and(eq(staff.id, staffId), eq(staff.institutionId, institutionId)),
    )
    .limit(1);
  return row?.staff ?? null;
}

async function getStructureInTenant(
  database: typeof import("@/db").db,
  institutionId: string,
  structureId: string,
) {
  const [row] = await database
    .select({ structure: staffSalaryStructures, branch: branches })
    .from(staffSalaryStructures)
    .innerJoin(branches, eq(branches.id, staffSalaryStructures.branchId))
    .where(
      and(
        eq(staffSalaryStructures.id, structureId),
        eq(branches.institutionId, institutionId),
        isNull(staffSalaryStructures.deletedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}

async function getAdvanceInTenant(
  database: typeof import("@/db").db,
  institutionId: string,
  advanceId: string,
) {
  const [row] = await database
    .select({ advance: staffAdvances, branch: branches })
    .from(staffAdvances)
    .innerJoin(branches, eq(branches.id, staffAdvances.branchId))
    .where(
      and(
        eq(staffAdvances.id, advanceId),
        eq(branches.institutionId, institutionId),
        isNull(staffAdvances.deletedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}

async function getPayslipInTenant(
  database: typeof import("@/db").db,
  institutionId: string,
  payslipId: string,
) {
  const [row] = await database
    .select({ payslip: salaryPayments, branch: branches })
    .from(salaryPayments)
    .innerJoin(branches, eq(branches.id, salaryPayments.branchId))
    .where(
      and(
        eq(salaryPayments.id, payslipId),
        eq(branches.institutionId, institutionId),
      ),
    )
    .limit(1);
  return row ?? null;
}

function toMoney(n: number): string {
  return n.toFixed(2);
}

export const salaryRouter = router({
  // -------- Structures --------
  structureByStaff: tenantProcedure
    .input(z.object({ staffId: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_fees");
      const s = await getStaffInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.staffId,
      );
      if (!s) throw new TRPCError({ code: "NOT_FOUND" });
      const [structure] = await ctx.db
        .select()
        .from(staffSalaryStructures)
        .where(
          and(
            eq(staffSalaryStructures.staffId, input.staffId),
            isNull(staffSalaryStructures.deletedAt),
          ),
        )
        .limit(1);
      if (!structure) return { structure: null, components: [] };
      const components = await ctx.db
        .select()
        .from(staffSalaryComponents)
        .where(eq(staffSalaryComponents.salaryStructureId, structure.id))
        .orderBy(
          asc(staffSalaryComponents.kind),
          asc(staffSalaryComponents.displayOrder),
        );
      return { structure, components };
    }),

  structureList: tenantProcedure
    .input(z.object({ branchId: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_fees");
      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      // Every active (non-soft-deleted) staff member in the branch,
      // joined to their structure (left, since some staff may not have
      // one yet) — UI surfaces "no structure set" for the nulls.
      const rows = await ctx.db
        .select({
          staff: {
            id: staff.id,
            firstName: staff.firstName,
            lastName: staff.lastName,
            designation: staff.designation,
          },
          structure: staffSalaryStructures,
        })
        .from(staff)
        .leftJoin(
          staffSalaryStructures,
          and(
            eq(staffSalaryStructures.staffId, staff.id),
            isNull(staffSalaryStructures.deletedAt),
          ),
        )
        .where(
          and(
            eq(staff.branchId, input.branchId),
            isNull(staff.deletedAt),
          ),
        )
        .orderBy(asc(staff.firstName), asc(staff.lastName));
      return rows;
    }),

  structureUpsert: tenantProcedure
    .input(
      z.object({
        staffId: z.string().min(1),
        basicSalary: z.number().nonnegative(),
        attendanceLinked: z.boolean(),
        effectiveFrom: z.string().min(1),
        components: z
          .array(
            z.object({
              kind: componentKindZ,
              label: z.string().trim().min(1).max(80),
              amount: z.number().nonnegative(),
            }),
          )
          .max(40),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_fees");
      const s = await getStaffInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.staffId,
      );
      if (!s) throw new TRPCError({ code: "NOT_FOUND" });
      if (!s.branchId)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Staff member has no branch assigned.",
        });

      const result = await ctx.db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(staffSalaryStructures)
          .where(
            and(
              eq(staffSalaryStructures.staffId, input.staffId),
              isNull(staffSalaryStructures.deletedAt),
            ),
          )
          .limit(1);
        let structureId: string;
        if (existing) {
          await tx
            .update(staffSalaryStructures)
            .set({
              basicSalary: toMoney(input.basicSalary),
              attendanceLinked: input.attendanceLinked,
              effectiveFrom: input.effectiveFrom,
              updatedAt: new Date(),
            })
            .where(eq(staffSalaryStructures.id, existing.id));
          structureId = existing.id;
          await tx
            .delete(staffSalaryComponents)
            .where(
              eq(staffSalaryComponents.salaryStructureId, existing.id),
            );
        } else {
          const [created] = await tx
            .insert(staffSalaryStructures)
            .values({
              staffId: input.staffId,
              branchId: s.branchId!,
              basicSalary: toMoney(input.basicSalary),
              attendanceLinked: input.attendanceLinked,
              effectiveFrom: input.effectiveFrom,
            })
            .returning();
          structureId = created.id;
        }
        if (input.components.length > 0) {
          let order = 0;
          await tx
            .insert(staffSalaryComponents)
            .values(
              input.components.map((c) => ({
                salaryStructureId: structureId,
                kind: c.kind,
                label: c.label,
                amount: toMoney(c.amount),
                displayOrder: order++,
              })),
            );
        }
        return { id: structureId };
      });
      await logAction({
        ctx,
        action: "salary_structure.upsert",
        entityType: "salary_structure",
        entityId: result.id,
        branchId: s.branchId,
        details: {
          basicSalary: input.basicSalary,
          components: input.components.length,
          attendanceLinked: input.attendanceLinked,
        },
      });
      return result;
    }),

  // -------- Advances (peshgi) --------
  advanceList: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        status: advanceStatusZ.optional(),
        staffId: z.string().optional(),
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
        eq(staffAdvances.branchId, input.branchId),
        isNull(staffAdvances.deletedAt),
      ];
      if (input.status) conditions.push(eq(staffAdvances.status, input.status));
      if (input.staffId) conditions.push(eq(staffAdvances.staffId, input.staffId));
      return ctx.db
        .select({
          advance: staffAdvances,
          staff: {
            id: staff.id,
            firstName: staff.firstName,
            lastName: staff.lastName,
            designation: staff.designation,
          },
        })
        .from(staffAdvances)
        .innerJoin(staff, eq(staff.id, staffAdvances.staffId))
        .where(and(...conditions))
        .orderBy(desc(staffAdvances.createdAt));
    }),

  advanceCreate: tenantProcedure
    .input(
      z.object({
        staffId: z.string().min(1),
        totalAmount: z.number().positive(),
        monthlyDeduction: z.number().positive(),
        reason: z.string().trim().max(500).optional(),
        startedMonth: payMonthSchema,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_fees");
      if (input.monthlyDeduction > input.totalAmount)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Monthly deduction can't exceed total advance.",
        });
      const s = await getStaffInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.staffId,
      );
      if (!s) throw new TRPCError({ code: "NOT_FOUND" });
      if (!s.branchId)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Staff member has no branch assigned.",
        });
      const [created] = await ctx.db
        .insert(staffAdvances)
        .values({
          staffId: input.staffId,
          branchId: s.branchId,
          totalAmount: toMoney(input.totalAmount),
          monthlyDeduction: toMoney(input.monthlyDeduction),
          remainingAmount: toMoney(input.totalAmount),
          reason: input.reason ?? null,
          startedMonth: input.startedMonth,
          status: "active",
          createdByUserId: ctx.user.id,
        })
        .returning();
      await logAction({
        ctx,
        action: "staff_advance.created",
        entityType: "staff_advance",
        entityId: created.id,
        branchId: s.branchId,
        details: {
          staffId: input.staffId,
          total: input.totalAmount,
          monthly: input.monthlyDeduction,
        },
      });
      return created;
    }),

  advanceCancel: tenantProcedure
    .input(
      z.object({
        id: z.string().min(1),
        reason: z.string().trim().max(500).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_fees");
      const row = await getAdvanceInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!row) throw new TRPCError({ code: "NOT_FOUND" });
      if (row.advance.status !== "active")
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Only active advances can be cancelled.",
        });
      const [updated] = await ctx.db
        .update(staffAdvances)
        .set({
          status: "cancelled",
          updatedAt: new Date(),
        })
        .where(eq(staffAdvances.id, input.id))
        .returning();
      await logAction({
        ctx,
        action: "staff_advance.cancelled",
        entityType: "staff_advance",
        entityId: row.advance.id,
        branchId: row.advance.branchId,
        details: { reason: input.reason ?? null },
      });
      return updated;
    }),

  // -------- Payslip generation --------
  // Idempotent monthly payslip generation. Walks every staff in the
  // branch that has a salary structure (non-soft-deleted) and either
  // inserts a fresh unpaid payslip or updates an existing UNPAID one.
  // Paid rows are skipped entirely. Advance remaining is NOT modified
  // here — see the file header for the rationale.
  generateMonth: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        payMonth: payMonthSchema,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_fees");
      const branch = await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      const structures = await ctx.db
        .select({
          structure: staffSalaryStructures,
          staffId: staffSalaryStructures.staffId,
        })
        .from(staffSalaryStructures)
        .innerJoin(staff, eq(staff.id, staffSalaryStructures.staffId))
        .where(
          and(
            eq(staffSalaryStructures.branchId, input.branchId),
            eq(staffSalaryStructures.isActive, true),
            isNull(staffSalaryStructures.deletedAt),
            isNull(staff.deletedAt),
          ),
        );

      let created = 0;
      let updated = 0;
      let skippedPaid = 0;

      await ctx.db.transaction(async (tx) => {
        for (const { structure } of structures) {
          // Skip if a paid payslip already exists for this (staff, month).
          const [existing] = await tx
            .select()
            .from(salaryPayments)
            .where(
              and(
                eq(salaryPayments.staffId, structure.staffId),
                eq(salaryPayments.payMonth, input.payMonth),
              ),
            )
            .limit(1);
          if (existing && existing.status === "paid") {
            skippedPaid++;
            continue;
          }

          // Components → totals + snapshot.
          const components = await tx
            .select()
            .from(staffSalaryComponents)
            .where(
              eq(
                staffSalaryComponents.salaryStructureId,
                structure.id,
              ),
            )
            .orderBy(asc(staffSalaryComponents.displayOrder));
          const allowancesTotal = components
            .filter((c) => c.kind === "allowance")
            .reduce((sum, c) => sum + Number(c.amount), 0);
          const deductionsTotal = components
            .filter((c) => c.kind === "deduction")
            .reduce((sum, c) => sum + Number(c.amount), 0);

          // Pick the oldest still-active advance whose started_month is
          // <= this payslip's pay_month, with remaining > 0. One per
          // payslip — multi-advance accounting would need its own
          // allocation table.
          const [advance] = await tx
            .select()
            .from(staffAdvances)
            .where(
              and(
                eq(staffAdvances.staffId, structure.staffId),
                eq(staffAdvances.status, "active"),
                isNull(staffAdvances.deletedAt),
                lte(staffAdvances.startedMonth, input.payMonth),
                sql`${staffAdvances.remainingAmount}::numeric > 0`,
              ),
            )
            .orderBy(asc(staffAdvances.createdAt))
            .limit(1);
          const advanceDeduction = advance
            ? Math.min(
                Number(advance.monthlyDeduction),
                Number(advance.remainingAmount),
              )
            : 0;

          // Staff attendance doesn't exist in this app — always 0
          // regardless of attendance_linked. UI surfaces the manual-
          // adjust note when the flag is on.
          const attendanceDeduction = 0;

          const basic = Number(structure.basicSalary);
          const netPay =
            basic +
            allowancesTotal -
            deductionsTotal -
            advanceDeduction -
            attendanceDeduction;

          const snapshot = components.map((c) => ({
            kind: c.kind,
            label: c.label,
            amount: c.amount,
          }));

          if (existing) {
            await tx
              .update(salaryPayments)
              .set({
                basicSalary: toMoney(basic),
                allowancesTotal: toMoney(allowancesTotal),
                deductionsTotal: toMoney(deductionsTotal),
                advanceDeduction: toMoney(advanceDeduction),
                attendanceDeduction: toMoney(attendanceDeduction),
                netPay: toMoney(netPay),
                componentsSnapshot: snapshot,
                updatedAt: new Date(),
              })
              .where(eq(salaryPayments.id, existing.id));
            updated++;
          } else {
            await tx.insert(salaryPayments).values({
              staffId: structure.staffId,
              branchId: input.branchId,
              payMonth: input.payMonth,
              basicSalary: toMoney(basic),
              allowancesTotal: toMoney(allowancesTotal),
              deductionsTotal: toMoney(deductionsTotal),
              advanceDeduction: toMoney(advanceDeduction),
              attendanceDeduction: toMoney(attendanceDeduction),
              netPay: toMoney(netPay),
              componentsSnapshot: snapshot,
              status: "unpaid",
              createdByUserId: ctx.user.id,
            });
            created++;
          }
        }
      });

      await logAction({
        ctx,
        action: "salary.generated",
        entityType: "salary_payment",
        entityLabel: input.payMonth,
        branchId: branch.id,
        details: { created, updated, skippedPaid, payMonth: input.payMonth },
      });
      return { created, updated, skippedPaid };
    }),

  list: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        payMonth: payMonthSchema,
        status: paymentStatusZ.optional(),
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
        eq(salaryPayments.branchId, input.branchId),
        eq(salaryPayments.payMonth, input.payMonth),
      ];
      if (input.status)
        conditions.push(eq(salaryPayments.status, input.status));
      return ctx.db
        .select({
          payslip: salaryPayments,
          staff: {
            id: staff.id,
            firstName: staff.firstName,
            lastName: staff.lastName,
            designation: staff.designation,
          },
        })
        .from(salaryPayments)
        .innerJoin(staff, eq(staff.id, salaryPayments.staffId))
        .where(and(...conditions))
        .orderBy(asc(staff.firstName), asc(staff.lastName));
    }),

  byId: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_fees");
      const row = await getPayslipInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!row) throw new TRPCError({ code: "NOT_FOUND" });
      const [staffRow] = await ctx.db
        .select()
        .from(staff)
        .where(eq(staff.id, row.payslip.staffId))
        .limit(1);
      return { payslip: row.payslip, staff: staffRow ?? null };
    }),

  markPaid: tenantProcedure
    .input(
      z.object({
        id: z.string().min(1),
        paidMethod: z.string().trim().max(40).optional(),
        notes: z.string().trim().max(500).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_fees");
      const row = await getPayslipInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!row) throw new TRPCError({ code: "NOT_FOUND" });
      if (row.payslip.status === "paid")
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Payslip already marked paid.",
        });
      await applyPaidTransition(ctx.db, [row.payslip]);
      const [updated] = await ctx.db
        .update(salaryPayments)
        .set({
          status: "paid",
          paidAt: new Date(),
          paidMethod: input.paidMethod ?? null,
          notes: input.notes ?? null,
          updatedAt: new Date(),
        })
        .where(eq(salaryPayments.id, input.id))
        .returning();
      await logAction({
        ctx,
        action: "salary.marked_paid",
        entityType: "salary_payment",
        entityId: row.payslip.id,
        branchId: row.payslip.branchId,
        details: {
          payMonth: row.payslip.payMonth,
          netPay: row.payslip.netPay,
        },
      });
      return updated;
    }),

  bulkMarkPaid: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        payMonth: payMonthSchema,
        paidMethod: z.string().trim().max(40).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_fees");
      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      const unpaid = await ctx.db
        .select()
        .from(salaryPayments)
        .where(
          and(
            eq(salaryPayments.branchId, input.branchId),
            eq(salaryPayments.payMonth, input.payMonth),
            eq(salaryPayments.status, "unpaid"),
          ),
        );
      if (unpaid.length === 0) return { marked: 0 };
      await applyPaidTransition(ctx.db, unpaid);
      await ctx.db
        .update(salaryPayments)
        .set({
          status: "paid",
          paidAt: new Date(),
          paidMethod: input.paidMethod ?? null,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(salaryPayments.branchId, input.branchId),
            eq(salaryPayments.payMonth, input.payMonth),
            eq(salaryPayments.status, "unpaid"),
          ),
        );
      await logAction({
        ctx,
        action: "salary.bulk_marked_paid",
        entityType: "salary_payment",
        entityLabel: input.payMonth,
        branchId: input.branchId,
        details: { count: unpaid.length, payMonth: input.payMonth },
      });
      return { marked: unpaid.length };
    }),

  // -------- Summaries --------
  summary: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        payMonth: payMonthSchema,
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_fees");
      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      const [row] = await ctx.db
        .select({
          totalNet: sql<string>`coalesce(sum(${salaryPayments.netPay}), 0)`,
          totalBasic: sql<string>`coalesce(sum(${salaryPayments.basicSalary}), 0)`,
          totalAllowances: sql<string>`coalesce(sum(${salaryPayments.allowancesTotal}), 0)`,
          totalDeductions: sql<string>`coalesce(sum(${salaryPayments.deductionsTotal}), 0)`,
          totalAdvanceDed: sql<string>`coalesce(sum(${salaryPayments.advanceDeduction}), 0)`,
          paidCount: sql<number>`count(*) filter (where status = 'paid')::int`,
          unpaidCount: sql<number>`count(*) filter (where status = 'unpaid')::int`,
        })
        .from(salaryPayments)
        .where(
          and(
            eq(salaryPayments.branchId, input.branchId),
            eq(salaryPayments.payMonth, input.payMonth),
          ),
        );
      return row;
    }),

  ownerSummary: tenantProcedure
    .input(z.object({ payMonth: payMonthSchema }))
    .query(async ({ ctx, input }) => {
      requirePermission(
        ctx.currentMembership.role as Role,
        "manage_branches",
      );
      const rows = await ctx.db
        .select({
          branchId: salaryPayments.branchId,
          branchName: branches.name,
          totalNet: sql<string>`coalesce(sum(${salaryPayments.netPay}), 0)`,
          paidCount: sql<number>`count(*) filter (where ${salaryPayments.status} = 'paid')::int`,
          unpaidCount: sql<number>`count(*) filter (where ${salaryPayments.status} = 'unpaid')::int`,
        })
        .from(salaryPayments)
        .innerJoin(branches, eq(branches.id, salaryPayments.branchId))
        .where(
          and(
            eq(branches.institutionId, ctx.currentInstitution.id),
            eq(salaryPayments.payMonth, input.payMonth),
          ),
        )
        .groupBy(salaryPayments.branchId, branches.name)
        .orderBy(asc(branches.name));
      const grandTotal = rows.reduce(
        (acc, r) => acc + Number(r.totalNet),
        0,
      );
      return { rows, grandTotal: grandTotal.toFixed(2) };
    }),
});

// Decrement advance remaining for each payslip's advance_deduction, and
// flip cleared advances. Called only when a payslip is transitioning
// from 'unpaid' → 'paid'. Uses the deterministic "oldest active with
// remaining > 0 and started_month <= payMonth" rule that generateMonth
// used — same advance gets the decrement.
async function applyPaidTransition(
  database: typeof import("@/db").db,
  payslips: SalaryPayment[],
): Promise<void> {
  for (const p of payslips) {
    const advanceDed = Number(p.advanceDeduction);
    if (advanceDed <= 0) continue;
    const [advance] = await database
      .select()
      .from(staffAdvances)
      .where(
        and(
          eq(staffAdvances.staffId, p.staffId),
          eq(staffAdvances.status, "active"),
          isNull(staffAdvances.deletedAt),
          lte(staffAdvances.startedMonth, p.payMonth),
          sql`${staffAdvances.remainingAmount}::numeric > 0`,
        ),
      )
      .orderBy(asc(staffAdvances.createdAt))
      .limit(1);
    if (!advance) continue;
    const newRemaining = Math.max(
      0,
      Number(advance.remainingAmount) - advanceDed,
    );
    await database
      .update(staffAdvances)
      .set({
        remainingAmount: toMoney(newRemaining),
        status: newRemaining === 0 ? "cleared" : "active",
        updatedAt: new Date(),
      })
      .where(eq(staffAdvances.id, advance.id));
  }
}
