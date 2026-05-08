// Installment-aware helpers for college vouchers. Schools and college
// full-pay vouchers go through the existing payment.ts path; non-full
// plans fan out into N child fee_installments and these helpers own
// (a) generating the child rows, (b) re-evaluating parent status when
// a child changes, and (c) minting the placeholder KuickPay PSID per
// row.
import { and, asc, eq, sql } from "drizzle-orm";
import type { DB } from "@/db";
import { vouchers, payments, feeInstallments } from "@/db/schema/vouchers";

type DbOrTx = Parameters<Parameters<DB["transaction"]>[0]>[0] | DB;

export type PlanType = "full" | "monthly" | "quarterly" | "custom";

export type CustomScheduleRow = { dueDate: Date; amount: number };

export type GenerateInstallmentsArgs = {
  voucher: {
    id: string;
    issueDate: Date;
    totalAmount: number; // payable total for the voucher
  };
  planType: Exclude<PlanType, "full">;
  count: number;
  customSchedule?: CustomScheduleRow[];
};

export type InstallmentDraft = {
  installmentNo: number;
  amount: number;
  dueDate: Date;
};

// Compute the schedule of installment rows for a given plan. Pure
// function: no DB writes, no side-effects. Caller decides where to
// insert (typically inside the same transaction as the voucher).
//
// Rounding: monthly / quarterly split the total evenly to two decimal
// places, with the *last* row absorbing the rounding remainder so the
// installments sum exactly to voucher.totalAmount.
export function generateInstallments(
  args: GenerateInstallmentsArgs,
): InstallmentDraft[] {
  const { voucher, planType, count, customSchedule } = args;

  if (planType === "custom") {
    if (!customSchedule || customSchedule.length === 0) {
      throw new Error("custom plan requires a non-empty schedule.");
    }
    const sumCents = customSchedule.reduce(
      (acc, r) => acc + Math.round(r.amount * 100),
      0,
    );
    const totalCents = Math.round(voucher.totalAmount * 100);
    if (sumCents !== totalCents) {
      throw new Error(
        `custom schedule sum (${(sumCents / 100).toFixed(2)}) must equal voucher total (${voucher.totalAmount.toFixed(2)}).`,
      );
    }
    return customSchedule.map((r, i) => ({
      installmentNo: i + 1,
      amount: r.amount,
      dueDate: r.dueDate,
    }));
  }

  if (count < 1 || count > 24) {
    throw new Error("Installment count must be between 1 and 24.");
  }

  const totalCents = Math.round(voucher.totalAmount * 100);
  const baseCents = Math.floor(totalCents / count);
  const remainderCents = totalCents - baseCents * count;
  const stepMonths = planType === "quarterly" ? 3 : 1;

  const rows: InstallmentDraft[] = [];
  for (let i = 0; i < count; i++) {
    const isLast = i === count - 1;
    const cents = baseCents + (isLast ? remainderCents : 0);
    const due = new Date(voucher.issueDate);
    due.setMonth(due.getMonth() + stepMonths * i);
    rows.push({
      installmentNo: i + 1,
      amount: cents / 100,
      dueDate: due,
    });
  }
  return rows;
}

// Placeholder KuickPay Payment Service ID. Real provider integration
// will replace this with an API call.
//
// TODO(phase-H+): swap for the real KuickPay biller API when the
// integration ships. Format must remain backwards-compatible so older
// vouchers don't break — extend with a leading version tag if needed.
export function generateKuickpayPsid(args: {
  branchCode: string;
  voucherNumber: string;
  installmentNo?: number;
}): string {
  const base = `KP-${args.branchCode}-${args.voucherNumber}`;
  return args.installmentNo
    ? `${base}-${String(args.installmentNo).padStart(2, "0")}`
    : base;
}

// Re-evaluate a parent voucher's status from its child installments
// when present, falling back to payment-row aggregation otherwise.
// Called from every code path that mutates installments or payments.
//
// Status mapping (uses the existing voucher_status enum):
//   - cancelled stays cancelled (terminal).
//   - all installments paid          → 'paid'
//   - some paid + some unpaid        → 'partially_paid'
//   - none paid AND today > earliest unpaid due_date → 'overdue'
//   - none paid otherwise            → 'issued'
//   No installments? Use the existing payment-based logic.
export async function recomputeVoucherStatus(
  tx: DbOrTx,
  voucherId: string,
): Promise<void> {
  const [v] = await tx
    .select()
    .from(vouchers)
    .where(eq(vouchers.id, voucherId))
    .limit(1);
  if (!v) return;
  if (v.status === "cancelled") return;

  // Check whether this voucher has any installments. We treat zero
  // installments as the school / full-pay path.
  const installmentRows = await tx
    .select()
    .from(feeInstallments)
    .where(eq(feeInstallments.voucherId, voucherId))
    .orderBy(asc(feeInstallments.installmentNo));

  const today = new Date();
  let nextStatus: typeof v.status = v.status;
  let paidSum = 0;

  if (installmentRows.length > 0) {
    let paidCount = 0;
    let earliestUnpaidDue: Date | null = null;
    for (const r of installmentRows) {
      paidSum += Number(r.paidAmount);
      if (r.status === "paid") paidCount += 1;
      else if (r.status === "unpaid" || r.status === "overdue") {
        const due = new Date(r.dueDate as unknown as string);
        if (!earliestUnpaidDue || due < earliestUnpaidDue)
          earliestUnpaidDue = due;
      }
    }
    if (paidCount === installmentRows.length) {
      nextStatus = "paid";
    } else if (paidCount > 0) {
      nextStatus = "partially_paid";
    } else if (earliestUnpaidDue && today > earliestUnpaidDue) {
      nextStatus = "overdue";
    } else {
      nextStatus = "issued";
    }
  } else {
    // Mirror the payment-row aggregation that previously lived in
    // payment.ts so the no-installment path stays unchanged.
    const [{ totalPaid }] = await tx
      .select({
        totalPaid: sql<string>`coalesce(sum(${payments.amount}), 0)`,
      })
      .from(payments)
      .where(
        and(
          eq(payments.voucherId, voucherId),
          eq(payments.isReversed, false),
        ),
      );
    paidSum = Number(totalPaid);
    const payable = Number(v.payableAmount);
    const dueDate = new Date(v.dueDate as unknown as string);
    if (paidSum >= payable && payable > 0) nextStatus = "paid";
    else if (paidSum > 0) nextStatus = "partially_paid";
    else if (today > dueDate) nextStatus = "overdue";
    else nextStatus = "issued";
  }

  await tx
    .update(vouchers)
    .set({
      paidAmount: paidSum.toFixed(2),
      status: nextStatus,
      updatedAt: new Date(),
    })
    .where(eq(vouchers.id, voucherId));
}
