// Fee reports router. Read-only views over vouchers + payments. All
// procedures require view_reports per the permission matrix; the UI
// also gates the tab on this same perm.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, asc, between, eq, sql } from "drizzle-orm";
import { router, tenantProcedure } from "../trpc";
import { branches } from "@/db/schema/branches";
import { classes, sections } from "@/db/schema/classes";
import { students } from "@/db/schema/people";
import { feeCategories } from "@/db/schema/fees";
import {
  vouchers,
  voucherLines,
  payments,
} from "@/db/schema/vouchers";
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

function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export const feeReportsRouter = router({
  // Daily collection rollup + per-category breakdown for the date range.
  collectionSummary: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        fromDate: z.coerce.date(),
        toDate: z.coerce.date(),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_reports");
      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );

      const from = toIsoDate(input.fromDate);
      const to = toIsoDate(input.toDate);

      // Daily totals.
      const dailyRows = await ctx.db
        .select({
          day: payments.paymentDate,
          total: sql<string>`coalesce(sum(${payments.amount}), 0)`,
        })
        .from(payments)
        .innerJoin(vouchers, eq(vouchers.id, payments.voucherId))
        .where(
          and(
            eq(vouchers.branchId, input.branchId),
            eq(payments.isReversed, false),
            between(payments.paymentDate, from, to),
          ),
        )
        .groupBy(payments.paymentDate)
        .orderBy(asc(payments.paymentDate));

      // Category breakdown — total paid is allocated to lines proportionally.
      // Simplification: report sum(amount) of voucher_lines for vouchers
      // with payments in range. That gives us a reasonable view of which
      // categories are drawing the cash.
      const categoryRows = await ctx.db
        .select({
          categoryId: feeCategories.id,
          categoryName: feeCategories.name,
          total: sql<string>`coalesce(sum(${voucherLines.amount}), 0)`,
        })
        .from(voucherLines)
        .innerJoin(vouchers, eq(vouchers.id, voucherLines.voucherId))
        .innerJoin(
          feeCategories,
          eq(feeCategories.id, voucherLines.feeCategoryId),
        )
        .innerJoin(payments, eq(payments.voucherId, vouchers.id))
        .where(
          and(
            eq(vouchers.branchId, input.branchId),
            eq(payments.isReversed, false),
            between(payments.paymentDate, from, to),
          ),
        )
        .groupBy(feeCategories.id, feeCategories.name)
        .orderBy(asc(feeCategories.name));

      const [{ totalCollected }] = await ctx.db
        .select({
          totalCollected: sql<string>`coalesce(sum(${payments.amount}), 0)`,
        })
        .from(payments)
        .innerJoin(vouchers, eq(vouchers.id, payments.voucherId))
        .where(
          and(
            eq(vouchers.branchId, input.branchId),
            eq(payments.isReversed, false),
            between(payments.paymentDate, from, to),
          ),
        );

      // Cash + online breakdown over the same range.
      const [byCash] = await ctx.db
        .select({
          total: sql<string>`coalesce(sum(${payments.amount}), 0)`,
        })
        .from(payments)
        .innerJoin(vouchers, eq(vouchers.id, payments.voucherId))
        .where(
          and(
            eq(vouchers.branchId, input.branchId),
            eq(payments.isReversed, false),
            eq(payments.method, "cash"),
            between(payments.paymentDate, from, to),
          ),
        );
      const [byOnline] = await ctx.db
        .select({
          total: sql<string>`coalesce(sum(${payments.amount}), 0)`,
        })
        .from(payments)
        .innerJoin(vouchers, eq(vouchers.id, payments.voucherId))
        .where(
          and(
            eq(vouchers.branchId, input.branchId),
            eq(payments.isReversed, false),
            eq(payments.method, "online_kuickpay"),
            between(payments.paymentDate, from, to),
          ),
        );

      // This-month total — calendar month containing today.
      const now = new Date();
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      const [thisMonth] = await ctx.db
        .select({
          total: sql<string>`coalesce(sum(${payments.amount}), 0)`,
        })
        .from(payments)
        .innerJoin(vouchers, eq(vouchers.id, payments.voucherId))
        .where(
          and(
            eq(vouchers.branchId, input.branchId),
            eq(payments.isReversed, false),
            between(
              payments.paymentDate,
              toIsoDate(monthStart),
              toIsoDate(monthEnd),
            ),
          ),
        );

      return {
        totalCollected: Number(totalCollected),
        thisMonth: Number(thisMonth?.total ?? 0),
        byCash: Number(byCash?.total ?? 0),
        byOnline: Number(byOnline?.total ?? 0),
        daily: dailyRows.map((r) => ({
          day: r.day as unknown as string,
          total: Number(r.total),
        })),
        byCategory: categoryRows.map((r) => ({
          categoryId: r.categoryId,
          categoryName: r.categoryName,
          total: Number(r.total),
        })),
      };
    }),

  // Per-class outstanding totals. Optional class / section narrows the
  // result. Excludes cancelled vouchers.
  outstandingFees: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        classId: z.string().min(1).optional(),
        sectionId: z.string().min(1).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_reports");
      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );

      const conditions = [
        eq(vouchers.branchId, input.branchId),
        sql`${vouchers.status} <> 'cancelled'`,
        sql`${vouchers.status} <> 'paid'`,
      ];
      if (input.classId)
        conditions.push(eq(students.currentClassId, input.classId));
      if (input.sectionId)
        conditions.push(eq(students.currentSectionId, input.sectionId));

      const byClass = await ctx.db
        .select({
          classId: classes.id,
          className: classes.name,
          studentCount: sql<string>`count(distinct ${vouchers.studentId})`,
          outstanding: sql<string>`coalesce(sum(${vouchers.payableAmount} - ${vouchers.paidAmount}), 0)`,
        })
        .from(vouchers)
        .innerJoin(students, eq(students.id, vouchers.studentId))
        .innerJoin(classes, eq(classes.id, students.currentClassId))
        .where(and(...conditions))
        .groupBy(classes.id, classes.name)
        .orderBy(asc(classes.name));

      // Per-student rows for drill-down.
      const byStudent = await ctx.db
        .select({
          studentId: students.id,
          firstName: students.firstName,
          lastName: students.lastName,
          grNumber: students.grNumber,
          classId: classes.id,
          className: classes.name,
          sectionName: sections.name,
          outstanding: sql<string>`coalesce(sum(${vouchers.payableAmount} - ${vouchers.paidAmount}), 0)`,
          voucherCount: sql<string>`count(${vouchers.id})`,
        })
        .from(vouchers)
        .innerJoin(students, eq(students.id, vouchers.studentId))
        .leftJoin(classes, eq(classes.id, students.currentClassId))
        .leftJoin(sections, eq(sections.id, students.currentSectionId))
        .where(and(...conditions))
        .groupBy(
          students.id,
          students.firstName,
          students.lastName,
          students.grNumber,
          classes.id,
          classes.name,
          sections.name,
        )
        .orderBy(asc(students.firstName));

      return {
        byClass: byClass.map((r) => ({
          classId: r.classId,
          className: r.className,
          studentCount: Number(r.studentCount),
          outstanding: Number(r.outstanding),
        })),
        byStudent: byStudent.map((r) => ({
          studentId: r.studentId,
          firstName: r.firstName,
          lastName: r.lastName,
          grNumber: r.grNumber,
          classId: r.classId,
          className: r.className,
          sectionName: r.sectionName,
          outstanding: Number(r.outstanding),
          voucherCount: Number(r.voucherCount),
        })),
      };
    }),

  defaulters: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        daysOverdue: z.number().int().nonnegative().max(3650).optional(),
        classId: z.string().min(1).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_reports");
      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );

      const conditions = [
        eq(vouchers.branchId, input.branchId),
        sql`${vouchers.status} not in ('paid', 'cancelled')`,
        sql`${vouchers.dueDate} < current_date`,
      ];
      if (input.classId)
        conditions.push(eq(students.currentClassId, input.classId));
      if (input.daysOverdue !== undefined && input.daysOverdue > 0) {
        conditions.push(
          sql`current_date - ${vouchers.dueDate}::date >= ${input.daysOverdue}`,
        );
      }

      const rows = await ctx.db
        .select({
          studentId: students.id,
          firstName: students.firstName,
          lastName: students.lastName,
          grNumber: students.grNumber,
          phone: students.emergencyContact,
          className: classes.name,
          sectionName: sections.name,
          voucherCount: sql<string>`count(${vouchers.id})`,
          oldestDays: sql<string>`coalesce(max(current_date - ${vouchers.dueDate}::date), 0)`,
          totalOutstanding: sql<string>`coalesce(sum(${vouchers.payableAmount} - ${vouchers.paidAmount}), 0)`,
        })
        .from(vouchers)
        .innerJoin(students, eq(students.id, vouchers.studentId))
        .leftJoin(classes, eq(classes.id, students.currentClassId))
        .leftJoin(sections, eq(sections.id, students.currentSectionId))
        .where(and(...conditions))
        .groupBy(
          students.id,
          students.firstName,
          students.lastName,
          students.grNumber,
          students.emergencyContact,
          classes.name,
          sections.name,
        )
        .orderBy(sql`coalesce(max(current_date - ${vouchers.dueDate}::date), 0) desc`);

      // Aging buckets based on the *oldest* overdue voucher for each
      // student.
      const buckets = {
        current: { count: 0, total: 0 }, // 1-30
        sixty: { count: 0, total: 0 }, // 31-60
        ninety: { count: 0, total: 0 }, // 61-90
        older: { count: 0, total: 0 }, // 91+
      };
      for (const r of rows) {
        const d = Number(r.oldestDays);
        const t = Number(r.totalOutstanding);
        if (d <= 30) {
          buckets.current.count += 1;
          buckets.current.total += t;
        } else if (d <= 60) {
          buckets.sixty.count += 1;
          buckets.sixty.total += t;
        } else if (d <= 90) {
          buckets.ninety.count += 1;
          buckets.ninety.total += t;
        } else {
          buckets.older.count += 1;
          buckets.older.total += t;
        }
      }

      return {
        rows: rows.map((r) => ({
          studentId: r.studentId,
          firstName: r.firstName,
          lastName: r.lastName,
          grNumber: r.grNumber,
          phone: r.phone,
          className: r.className,
          sectionName: r.sectionName,
          voucherCount: Number(r.voucherCount),
          oldestDays: Number(r.oldestDays),
          totalOutstanding: Number(r.totalOutstanding),
        })),
        buckets,
      };
    }),

  paymentsByMethod: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        fromDate: z.coerce.date(),
        toDate: z.coerce.date(),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_reports");
      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );

      const from = toIsoDate(input.fromDate);
      const to = toIsoDate(input.toDate);

      const rows = await ctx.db
        .select({
          method: payments.method,
          count: sql<string>`count(${payments.id})`,
          total: sql<string>`coalesce(sum(${payments.amount}), 0)`,
        })
        .from(payments)
        .innerJoin(vouchers, eq(vouchers.id, payments.voucherId))
        .where(
          and(
            eq(vouchers.branchId, input.branchId),
            eq(payments.isReversed, false),
            between(payments.paymentDate, from, to),
          ),
        )
        .groupBy(payments.method);

      return rows.map((r) => ({
        method: r.method,
        count: Number(r.count),
        total: Number(r.total),
      }));
    }),
});
