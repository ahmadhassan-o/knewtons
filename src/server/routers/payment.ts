// Payment router. record() inserts a payment row and updates the
// voucher's paid_amount + status; reverse() flips the is_reversed flag
// and recomputes the same fields. Reads need view_fees, mutations
// need manage_fees.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, sql as sqlNum } from "drizzle-orm";
import { router, tenantProcedure } from "../trpc";
import { branches } from "@/db/schema/branches";
import { students } from "@/db/schema/people";
import { users } from "@/db/schema/auth";
import { vouchers, payments, feeInstallments } from "@/db/schema/vouchers";
import { requirePermission, type Role } from "@/lib/permissions";
import { logAction } from "@/lib/audit";
import { recomputeVoucherStatus } from "@/lib/installment-helpers";

const methodEnum = z.enum([
  "cash",
  "cheque",
  "bank_transfer",
  "online_kuickpay",
  "card",
  "other",
]);

async function getVoucherInTenant(
  database: typeof import("@/db").db,
  institutionId: string,
  voucherId: string,
) {
  const [row] = await database
    .select({ voucher: vouchers, branchId: branches.id })
    .from(vouchers)
    .innerJoin(branches, eq(branches.id, vouchers.branchId))
    .where(
      and(
        eq(vouchers.id, voucherId),
        eq(branches.institutionId, institutionId),
      ),
    )
    .limit(1);
  return row ?? null;
}

// recomputeVoucherStatus lives in installment-helpers.ts now so the
// installment-aware path (college plans) and the legacy payment-only
// path (school full-pay) share one implementation.

export const paymentRouter = router({
  record: tenantProcedure
    .input(
      z.object({
        voucherId: z.string().min(1),
        // Required when the voucher has child installments (college
        // plans). Schools / college full-pay vouchers leave it null
        // and the payment lands against the parent voucher.
        installmentId: z.string().min(1).optional(),
        amount: z.number().positive().max(99_999_999),
        paymentDate: z.coerce.date(),
        method: methodEnum,
        referenceNumber: z.string().trim().max(80).optional(),
        bankName: z.string().trim().max(80).optional(),
        notes: z.string().trim().max(500).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_fees");

      const found = await getVoucherInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.voucherId,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });
      if (found.voucher.status === "cancelled") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Cannot record payment on a cancelled voucher.",
        });
      }

      // Reference / bank requirements per method.
      const requiresReference = ["cheque", "bank_transfer", "online_kuickpay", "card"];
      const requiresBank = ["cheque", "bank_transfer"];
      if (
        requiresReference.includes(input.method) &&
        !input.referenceNumber?.trim()
      ) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Reference number is required for this payment method.",
        });
      }
      if (
        requiresBank.includes(input.method) &&
        !input.bankName?.trim()
      ) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Bank name is required for this payment method.",
        });
      }

      // Vouchers with installments require payments to target a
      // specific installment so per-row paid_amount stays correct.
      const [hasInstallment] = await ctx.db
        .select({ id: feeInstallments.id })
        .from(feeInstallments)
        .where(eq(feeInstallments.voucherId, input.voucherId))
        .limit(1);
      if (hasInstallment && !input.installmentId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            "This voucher uses an installment plan. Pick an installment to apply the payment to.",
        });
      }
      if (!hasInstallment && input.installmentId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "This voucher has no installments — drop installmentId.",
        });
      }

      const result = await ctx.db.transaction(async (tx) => {
        let installmentForLog: {
          id: string;
          installmentNo: number;
        } | null = null;
        const [created] = await tx
          .insert(payments)
          .values({
            voucherId: input.voucherId,
            amount: input.amount.toFixed(2),
            paymentDate: input.paymentDate.toISOString().slice(0, 10),
            method: input.method,
            referenceNumber: input.referenceNumber ?? null,
            bankName: input.bankName ?? null,
            receivedByUserId: ctx.user.id,
            notes: input.notes ?? null,
          })
          .returning();
        if (!created) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

        if (input.installmentId) {
          const [inst] = await tx
            .select()
            .from(feeInstallments)
            .where(
              and(
                eq(feeInstallments.id, input.installmentId),
                eq(feeInstallments.voucherId, input.voucherId),
              ),
            )
            .limit(1);
          if (!inst) {
            throw new TRPCError({
              code: "NOT_FOUND",
              message: "Installment not found on this voucher.",
            });
          }
          if (inst.status === "cancelled") {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "Cannot record payment against a cancelled installment.",
            });
          }
          const newPaid = Number(inst.paidAmount) + input.amount;
          const expected = Number(inst.amount);
          // Treat a payment that meets or exceeds the row total as a
          // full payment; the parent voucher's recompute step decides
          // overall status. Over-paying is allowed (e.g. fines) — we
          // don't refuse it.
          const nextInstStatus =
            newPaid + 0.005 >= expected ? "paid" : inst.status;
          await tx
            .update(feeInstallments)
            .set({
              paidAmount: newPaid.toFixed(2),
              status: nextInstStatus,
              paidAt: nextInstStatus === "paid" ? new Date() : inst.paidAt,
              updatedAt: new Date(),
            })
            .where(eq(feeInstallments.id, inst.id));
          installmentForLog = {
            id: inst.id,
            installmentNo: inst.installmentNo,
          };
        }

        await recomputeVoucherStatus(tx, input.voucherId);

        const [updatedVoucher] = await tx
          .select()
          .from(vouchers)
          .where(eq(vouchers.id, input.voucherId))
          .limit(1);
        return {
          payment: created,
          voucher: updatedVoucher,
          installmentForLog,
        };
      });

      await logAction({
        ctx,
        action: "payment.recorded",
        entityType: "payment",
        entityId: result.payment.id,
        entityLabel: result.voucher?.voucherNumber ?? null,
        branchId: result.voucher?.branchId ?? null,
        details: {
          amount: input.amount,
          method: input.method,
          voucherId: input.voucherId,
          installmentId: input.installmentId ?? null,
        },
      });

      if (result.installmentForLog) {
        await logAction({
          ctx,
          action: "installment.paid",
          entityType: "fee_installment",
          entityId: result.installmentForLog.id,
          entityLabel: `${result.voucher?.voucherNumber ?? ""} #${result.installmentForLog.installmentNo}`,
          branchId: result.voucher?.branchId ?? null,
          details: {
            voucherId: input.voucherId,
            installmentNo: result.installmentForLog.installmentNo,
            amount: input.amount,
          },
        });
      }

      return result;
    }),

  reverse: tenantProcedure
    .input(
      z.object({
        paymentId: z.string().min(1),
        reason: z.string().trim().min(1).max(500),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_fees");

      const [row] = await ctx.db
        .select({ payment: payments, voucher: vouchers })
        .from(payments)
        .innerJoin(vouchers, eq(vouchers.id, payments.voucherId))
        .innerJoin(branches, eq(branches.id, vouchers.branchId))
        .where(
          and(
            eq(payments.id, input.paymentId),
            eq(branches.institutionId, ctx.currentInstitution.id),
          ),
        )
        .limit(1);
      if (!row) throw new TRPCError({ code: "NOT_FOUND" });
      if (row.payment.isReversed) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "This payment is already reversed.",
        });
      }

      const result = await ctx.db.transaction(async (tx) => {
        const [updated] = await tx
          .update(payments)
          .set({
            isReversed: true,
            reversedAt: new Date(),
            reversedByUserId: ctx.user.id,
            reversalReason: input.reason,
          })
          .where(eq(payments.id, input.paymentId))
          .returning();

        // For installment vouchers, walk the children and rebuild
        // each one's paid_amount / status from the surviving (non-
        // reversed) payment rows. We don't store the link
        // payment ↔ installment today, so we recompute by
        // re-applying remaining payments in chronological order
        // against the installment cells. The simpler invariant we
        // enforce: per-installment paid_amount = sum of non-reversed
        // payments allocated to it. Since we don't track allocation,
        // assume FIFO across installments by installment_no until
        // each is fully paid.
        const installments = await tx
          .select()
          .from(feeInstallments)
          .where(eq(feeInstallments.voucherId, row.payment.voucherId))
          .orderBy(feeInstallments.installmentNo);
        if (installments.length > 0) {
          const liveTotal = await tx
            .select({
              total: sqlNum`coalesce(sum(${payments.amount}), 0)`,
            })
            .from(payments)
            .where(
              and(
                eq(payments.voucherId, row.payment.voucherId),
                eq(payments.isReversed, false),
              ),
            );
          let remaining = Number(liveTotal[0]?.total ?? 0);
          for (const inst of installments) {
            if (inst.status === "cancelled") continue;
            const need = Number(inst.amount);
            const allocated = Math.min(remaining, need);
            const isFull = allocated + 0.005 >= need;
            await tx
              .update(feeInstallments)
              .set({
                paidAmount: allocated.toFixed(2),
                status: isFull ? "paid" : "unpaid",
                paidAt: isFull ? new Date() : null,
                updatedAt: new Date(),
              })
              .where(eq(feeInstallments.id, inst.id));
            remaining = Math.max(0, remaining - allocated);
          }
        }

        await recomputeVoucherStatus(tx, row.payment.voucherId);
        return updated;
      });
      if (result) {
        await logAction({
          ctx,
          action: "payment.reversed",
          entityType: "payment",
          entityId: result.id,
          entityLabel: row.voucher.voucherNumber,
          branchId: row.voucher.branchId,
          details: {
            amount: Number(result.amount),
            reason: input.reason,
          },
        });
      }
      return result;
    }),

  listForVoucher: tenantProcedure
    .input(z.object({ voucherId: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_fees");

      const found = await getVoucherInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.voucherId,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      return ctx.db
        .select({
          payment: payments,
          receivedBy: { id: users.id, name: users.name },
        })
        .from(payments)
        .leftJoin(users, eq(users.id, payments.receivedByUserId))
        .where(eq(payments.voucherId, input.voucherId))
        .orderBy(desc(payments.createdAt));
    }),

  listRecent: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        limit: z.number().int().positive().max(200).default(50),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_fees");

      const rows = await ctx.db
        .select({
          payment: payments,
          voucher: vouchers,
          student: students,
          receivedBy: { id: users.id, name: users.name },
        })
        .from(payments)
        .innerJoin(vouchers, eq(vouchers.id, payments.voucherId))
        .innerJoin(students, eq(students.id, vouchers.studentId))
        .leftJoin(users, eq(users.id, payments.receivedByUserId))
        .where(eq(vouchers.branchId, input.branchId))
        .orderBy(desc(payments.createdAt))
        .limit(input.limit);
      return rows;
    }),
});
