// Payment router. record() inserts a payment row and updates the
// voucher's paid_amount + status; reverse() flips the is_reversed flag
// and recomputes the same fields. Reads need view_fees, mutations
// need manage_fees.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, sql } from "drizzle-orm";
import { router, tenantProcedure } from "../trpc";
import { branches } from "@/db/schema/branches";
import { students } from "@/db/schema/people";
import { users } from "@/db/schema/auth";
import { vouchers, payments } from "@/db/schema/vouchers";
import { requirePermission, type Role } from "@/lib/permissions";
import { logAction } from "@/lib/audit";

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

async function recomputeVoucherStatus(
  tx: Parameters<Parameters<typeof import("@/db").db["transaction"]>[0]>[0],
  voucherId: string,
) {
  const [v] = await tx
    .select()
    .from(vouchers)
    .where(eq(vouchers.id, voucherId))
    .limit(1);
  if (!v) return;

  const [{ totalPaid }] = await tx
    .select({
      totalPaid: sql<string>`coalesce(sum(${payments.amount}), 0)`,
    })
    .from(payments)
    .where(
      and(eq(payments.voucherId, voucherId), eq(payments.isReversed, false)),
    );

  const paidNum = Number(totalPaid);
  const payable = Number(v.payableAmount);
  const dueDate = new Date(v.dueDate as unknown as string);
  const today = new Date();

  let status: typeof v.status = v.status;
  if (status !== "cancelled") {
    if (paidNum >= payable && payable > 0) status = "paid";
    else if (paidNum > 0) status = "partially_paid";
    else if (today > dueDate) status = "overdue";
    else status = "issued";
  }

  await tx
    .update(vouchers)
    .set({
      paidAmount: paidNum.toFixed(2),
      status,
      updatedAt: new Date(),
    })
    .where(eq(vouchers.id, voucherId));
}

export const paymentRouter = router({
  record: tenantProcedure
    .input(
      z.object({
        voucherId: z.string().min(1),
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

      const result = await ctx.db.transaction(async (tx) => {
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

        await recomputeVoucherStatus(tx, input.voucherId);

        const [updatedVoucher] = await tx
          .select()
          .from(vouchers)
          .where(eq(vouchers.id, input.voucherId))
          .limit(1);
        return { payment: created, voucher: updatedVoucher };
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
        },
      });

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
