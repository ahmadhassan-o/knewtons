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
  feeInstallments,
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

      // Outstanding = (full-pay vouchers' unpaid balance) +
      // (installment rows still unpaid). Cancelled / fully paid items
      // are excluded. We do this in raw SQL so the union stays a
      // single round-trip per drill-down.
      const classFilter = input.classId
        ? sql`and ${students.currentClassId} = ${input.classId}`
        : sql``;
      const sectionFilter = input.sectionId
        ? sql`and ${students.currentSectionId} = ${input.sectionId}`
        : sql``;

      const byClassRows = await ctx.db.execute(sql`
        with combined as (
          select
            ${vouchers.studentId} as student_id,
            (${vouchers.payableAmount} - ${vouchers.paidAmount})::numeric as outstanding
          from ${vouchers}
          inner join ${students} as v_st on v_st.id = ${vouchers.studentId}
          where ${vouchers.branchId} = ${input.branchId}
            and ${vouchers.planType} = 'full'
            and ${vouchers.status} not in ('paid','cancelled')
            and v_st.deleted_at is null
          union all
          select
            ${vouchers.studentId} as student_id,
            (${feeInstallments.amount} - ${feeInstallments.paidAmount})::numeric as outstanding
          from ${feeInstallments}
          inner join ${vouchers} on ${vouchers.id} = ${feeInstallments.voucherId}
          inner join ${students} as i_st on i_st.id = ${vouchers.studentId}
          where ${vouchers.branchId} = ${input.branchId}
            and ${feeInstallments.status} in ('unpaid','overdue')
            and i_st.deleted_at is null
        )
        select
          ${classes.id}                                 as "classId",
          ${classes.name}                               as "className",
          count(distinct combined.student_id)::int      as "studentCount",
          coalesce(sum(combined.outstanding), 0)::numeric as "outstanding"
        from combined
        inner join ${students} on ${students.id} = combined.student_id
        inner join ${classes}  on ${classes.id}  = ${students.currentClassId}
        where 1=1 ${classFilter} ${sectionFilter}
        group by ${classes.id}, ${classes.name}
        order by ${classes.name} asc
      `);

      const byStudentRows = await ctx.db.execute(sql`
        with combined as (
          select
            ${vouchers.studentId} as student_id,
            ${vouchers.id}        as item_id,
            (${vouchers.payableAmount} - ${vouchers.paidAmount})::numeric as outstanding
          from ${vouchers}
          inner join ${students} as v_st on v_st.id = ${vouchers.studentId}
          where ${vouchers.branchId} = ${input.branchId}
            and ${vouchers.planType} = 'full'
            and ${vouchers.status} not in ('paid','cancelled')
            and v_st.deleted_at is null
          union all
          select
            ${vouchers.studentId} as student_id,
            ${feeInstallments.id} as item_id,
            (${feeInstallments.amount} - ${feeInstallments.paidAmount})::numeric as outstanding
          from ${feeInstallments}
          inner join ${vouchers} on ${vouchers.id} = ${feeInstallments.voucherId}
          inner join ${students} as i_st on i_st.id = ${vouchers.studentId}
          where ${vouchers.branchId} = ${input.branchId}
            and ${feeInstallments.status} in ('unpaid','overdue')
            and i_st.deleted_at is null
        )
        select
          ${students.id}        as "studentId",
          ${students.firstName} as "firstName",
          ${students.lastName}  as "lastName",
          ${students.grNumber}  as "grNumber",
          ${classes.id}         as "classId",
          ${classes.name}       as "className",
          ${sections.name}      as "sectionName",
          coalesce(sum(combined.outstanding), 0)::numeric as "outstanding",
          count(combined.item_id)::int                    as "voucherCount"
        from combined
        inner join ${students} on ${students.id} = combined.student_id
        left join ${classes}   on ${classes.id}  = ${students.currentClassId}
        left join ${sections}  on ${sections.id} = ${students.currentSectionId}
        where 1=1 ${classFilter} ${sectionFilter}
        group by ${students.id}, ${students.firstName}, ${students.lastName},
                 ${students.grNumber}, ${classes.id}, ${classes.name},
                 ${sections.name}
        order by ${students.firstName} asc
      `);

      const byClass = (
        byClassRows as unknown as { rows: Record<string, unknown>[] }
      ).rows;
      const byStudent = (
        byStudentRows as unknown as { rows: Record<string, unknown>[] }
      ).rows;

      return {
        byClass: byClass.map((r) => ({
          classId: r.classId == null ? null : String(r.classId),
          className: r.className == null ? null : String(r.className),
          studentCount: Number(r.studentCount ?? 0),
          outstanding: Number(r.outstanding ?? 0),
        })),
        byStudent: byStudent.map((r) => ({
          studentId: String(r.studentId),
          firstName: String(r.firstName ?? ""),
          lastName: String(r.lastName ?? ""),
          grNumber: String(r.grNumber ?? ""),
          classId: r.classId == null ? null : String(r.classId),
          className: r.className == null ? null : String(r.className),
          sectionName: r.sectionName == null ? null : String(r.sectionName),
          outstanding: Number(r.outstanding ?? 0),
          voucherCount: Number(r.voucherCount ?? 0),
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

      // Defaulters are aggregated per student. We union two streams:
      //
      //   • Full-pay vouchers — overdue based on voucher.due_date when
      //     plan_type='full' and status not in (paid, cancelled).
      //   • Installment rows — overdue based on installment.due_date
      //     when status in (unpaid, overdue).
      //
      // Then we group by student and pick the largest oldestDays /
      // sum of outstanding across both streams.
      const classCondition = input.classId
        ? sql`and ${students.currentClassId} = ${input.classId}`
        : sql``;
      const daysCondition =
        input.daysOverdue && input.daysOverdue > 0
          ? input.daysOverdue
          : 0;

      const rows = await ctx.db.execute(sql`
        with
        full_due as (
          select
            ${vouchers.studentId} as student_id,
            ${vouchers.id} as item_id,
            (current_date - ${vouchers.dueDate}::date)::int as days_overdue,
            (${vouchers.payableAmount} - ${vouchers.paidAmount})::numeric as outstanding
          from ${vouchers}
          inner join ${students} on ${students.id} = ${vouchers.studentId}
          where ${vouchers.branchId} = ${input.branchId}
            and ${vouchers.planType} = 'full'
            and ${vouchers.status} not in ('paid','cancelled')
            and ${vouchers.dueDate} < current_date
            and ${students.deletedAt} is null
        ),
        inst_due as (
          select
            ${vouchers.studentId} as student_id,
            ${feeInstallments.id} as item_id,
            (current_date - ${feeInstallments.dueDate}::date)::int as days_overdue,
            (${feeInstallments.amount} - ${feeInstallments.paidAmount})::numeric as outstanding
          from ${feeInstallments}
          inner join ${vouchers} on ${vouchers.id} = ${feeInstallments.voucherId}
          inner join ${students} on ${students.id} = ${vouchers.studentId}
          where ${vouchers.branchId} = ${input.branchId}
            and ${feeInstallments.status} in ('unpaid','overdue')
            and ${feeInstallments.dueDate} < current_date
            and ${students.deletedAt} is null
        ),
        combined as (
          select * from full_due union all select * from inst_due
        )
        select
          ${students.id}              as "studentId",
          ${students.firstName}       as "firstName",
          ${students.lastName}        as "lastName",
          ${students.grNumber}        as "grNumber",
          ${students.emergencyContact} as "phone",
          ${classes.name}             as "className",
          ${sections.name}            as "sectionName",
          count(combined.item_id)::int as "voucherCount",
          coalesce(max(combined.days_overdue), 0)::int as "oldestDays",
          coalesce(sum(combined.outstanding), 0)::numeric as "totalOutstanding"
        from combined
        inner join ${students} on ${students.id} = combined.student_id
        left join ${classes} on ${classes.id} = ${students.currentClassId}
        left join ${sections} on ${sections.id} = ${students.currentSectionId}
        where 1=1 ${classCondition}
        ${
          daysCondition > 0
            ? sql`and combined.days_overdue >= ${daysCondition}`
            : sql``
        }
        group by ${students.id}, ${students.firstName}, ${students.lastName},
                 ${students.grNumber}, ${students.emergencyContact},
                 ${classes.name}, ${sections.name}
        order by max(combined.days_overdue) desc
      `);

      // Postgres returns these as untyped via execute(); coerce.
      const rawRows = (
        rows as unknown as { rows: Record<string, unknown>[] }
      ).rows;

      // Aging buckets based on the *oldest* overdue item for each
      // student (voucher or installment, whichever is older).
      const buckets = {
        current: { count: 0, total: 0 }, // 1-30
        sixty: { count: 0, total: 0 }, // 31-60
        ninety: { count: 0, total: 0 }, // 61-90
        older: { count: 0, total: 0 }, // 91+
      };
      const normalisedRows = rawRows.map((r) => ({
        studentId: String(r.studentId),
        firstName: String(r.firstName ?? ""),
        lastName: String(r.lastName ?? ""),
        grNumber: String(r.grNumber ?? ""),
        phone: r.phone == null ? null : String(r.phone),
        className: r.className == null ? null : String(r.className),
        sectionName: r.sectionName == null ? null : String(r.sectionName),
        voucherCount: Number(r.voucherCount ?? 0),
        oldestDays: Number(r.oldestDays ?? 0),
        totalOutstanding: Number(r.totalOutstanding ?? 0),
      }));
      for (const r of normalisedRows) {
        const d = r.oldestDays;
        const t = r.totalOutstanding;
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

      return { rows: normalisedRows, buckets };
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
