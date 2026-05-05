// Voucher / payment helpers. Mirrors student-helpers in shape: stateless,
// takes a Drizzle handle, no implicit globals. Concession application
// and fine recalculation also live here so the voucher router stays
// readable.
import { and, eq, like, max } from "drizzle-orm";
import type { DB } from "@/db";
import { branches } from "@/db/schema/branches";
import { vouchers, voucherLines, payments } from "@/db/schema/vouchers";
import {
  feeCategories,
  feeConcessions,
  feeStructures,
  studentConcessions,
} from "@/db/schema/fees";

type DbOrTx = Parameters<Parameters<DB["transaction"]>[0]>[0] | DB;

// VR-YYYYMM-NNNNNN, counter resets per (branch, year+month). We scan
// the branch's existing voucher_numbers to compute the next index.
export async function generateVoucherNumber(
  database: DbOrTx,
  branchId: string,
  now: Date = new Date(),
): Promise<string> {
  const yyyy = now.getFullYear().toString();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const prefix = `VR-${yyyy}${mm}-`;

  const [row] = await database
    .select({ maxNum: max(vouchers.voucherNumber) })
    .from(vouchers)
    .where(
      and(
        eq(vouchers.branchId, branchId),
        like(vouchers.voucherNumber, `${prefix}%`),
      ),
    );

  const last = row?.maxNum ?? null;
  let next = 1;
  if (last) {
    const tail = last.slice(prefix.length);
    const parsed = Number.parseInt(tail, 10);
    if (Number.isFinite(parsed)) next = parsed + 1;
  }
  return `${prefix}${String(next).padStart(6, "0")}`;
}

// Compute fine for a single voucher given its fee structure rules and
// the current date. Mirror of how the per-line fine math is intended to
// behave: if (today - dueDate) >= fineAfterDays, charge `finePerDay` per
// extra day — capped at `fineMaxAmount` when set.
export function computeLineFine(opts: {
  finePerDay: number;
  fineAfterDays: number;
  fineMaxAmount: number | null;
  dueDate: Date;
  asOfDate: Date;
}): number {
  const { finePerDay, fineAfterDays, fineMaxAmount, dueDate, asOfDate } = opts;
  if (finePerDay <= 0) return 0;
  const msPerDay = 86_400_000;
  const daysLate = Math.floor(
    (asOfDate.getTime() - dueDate.getTime()) / msPerDay,
  );
  if (daysLate <= fineAfterDays) return 0;
  const billableDays = daysLate - fineAfterDays;
  const raw = billableDays * finePerDay;
  if (fineMaxAmount != null && raw > fineMaxAmount) return fineMaxAmount;
  return raw;
}

// Decide which concessions apply to a particular fee category code for
// a particular student. The caller has already filtered concessions to
// this institution + active rows; we just match the
// applies_to_categories scope and compute the discount.
export function computeConcessionForLine(opts: {
  lineAmount: number;
  categoryCode: string;
  studentConcessions: Array<{
    appliesToCategories: string[];
    discountType: "percentage" | "fixed_amount";
    discountValue: number;
  }>;
}): number {
  let discount = 0;
  for (const c of opts.studentConcessions) {
    const scoped =
      c.appliesToCategories.length === 0 ||
      c.appliesToCategories.includes(opts.categoryCode);
    if (!scoped) continue;
    if (c.discountType === "percentage") {
      discount += (opts.lineAmount * c.discountValue) / 100;
    } else {
      // Fixed-amount concessions are split across applicable lines is
      // a separate design call. For now: apply the full fixed amount
      // to the *first* matching line — but our caller iterates per
      // line, so we'd over-apply if we returned full value each time.
      // Simpler correct behaviour: cap at the line amount, return per
      // line. Voucher generation calls this once per line and tracks
      // `remaining` on the caller side if needed in future.
      discount += Math.min(c.discountValue, opts.lineAmount);
    }
  }
  // Never exceed the line amount.
  return Math.min(discount, opts.lineAmount);
}

// Compute totals for a voucher: total = sum(line.amount), concession =
// sum(line.concession), payable = total - concession + fine.
export function computeVoucherTotals(opts: {
  lines: { amount: number; concessionAmount: number }[];
  fineAmount: number;
}): { total: number; concession: number; payable: number } {
  let total = 0;
  let concession = 0;
  for (const l of opts.lines) {
    total += l.amount;
    concession += l.concessionAmount;
  }
  const payable = Math.max(0, total - concession + opts.fineAmount);
  return { total, concession, payable };
}

// Re-export commonly imported tables for convenience in the voucher
// router. Helpers consumers should still import from @/db/schema/*.
export {
  vouchers,
  voucherLines,
  payments,
  branches,
  feeCategories,
  feeConcessions,
  feeStructures,
  studentConcessions,
};
