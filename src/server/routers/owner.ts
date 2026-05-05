// Owner-facing aggregate read APIs. Powers the cross-branch widgets on
// /dashboard and the per-branch table beneath. Owner role only — these
// queries roll up data across every branch in the institution.
import { z } from "zod";
import { and, asc, between, eq, inArray, sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { router, tenantProcedure } from "../trpc";
import { branches } from "@/db/schema/branches";
import { staff, students, admissionInquiries } from "@/db/schema/people";
import { vouchers, payments } from "@/db/schema/vouchers";
import type { Role } from "@/lib/permissions";

function requireOwner(role: Role | string): void {
  if (role !== "owner") {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Owner role required.",
    });
  }
}

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function monthBounds(now: Date = new Date()): { start: string; end: string } {
  return {
    start: isoDate(new Date(now.getFullYear(), now.getMonth(), 1)),
    end: isoDate(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
  };
}

export const ownerRouter = router({
  institutionStats: tenantProcedure.query(async ({ ctx }) => {
    requireOwner(ctx.currentMembership.role);
    const institutionId = ctx.currentInstitution.id;
    const { start, end } = monthBounds();

    // Resolve every active branch ID once so per-branch joins can scope
    // efficiently with inArray().
    const branchRows = await ctx.db
      .select({
        id: branches.id,
        isActive: branches.isActive,
      })
      .from(branches)
      .where(eq(branches.institutionId, institutionId));
    const branchIds = branchRows.map((b) => b.id);
    const totalBranches = branchRows.length;
    const activeBranches = branchRows.filter((b) => b.isActive).length;

    if (branchIds.length === 0) {
      return {
        totalBranches: 0,
        activeBranches: 0,
        totalStudents: 0,
        totalStaff: 0,
        totalActiveInquiries: 0,
        thisMonthCollection: 0,
        thisMonthPending: 0,
        totalDefaulters: 0,
      };
    }

    const [
      studentsRow,
      staffRow,
      inquiriesRow,
      collectedRow,
      pendingRow,
      defaultersRow,
    ] = await Promise.all([
      ctx.db
        .select({
          n: sql<string>`count(*)::int`,
        })
        .from(students)
        .where(
          and(
            inArray(students.branchId, branchIds),
            eq(students.admissionStatus, "enrolled"),
          ),
        ),
      ctx.db
        .select({
          n: sql<string>`count(*)::int`,
        })
        .from(staff)
        .where(
          and(
            eq(staff.institutionId, institutionId),
            eq(staff.employmentStatus, "active"),
          ),
        ),
      ctx.db
        .select({
          n: sql<string>`count(*)::int`,
        })
        .from(admissionInquiries)
        .where(
          and(
            inArray(admissionInquiries.branchId, branchIds),
            inArray(
              admissionInquiries.status,
              ["new", "contacted", "test_scheduled", "tested"] as const,
            ),
          ),
        ),
      ctx.db
        .select({
          total: sql<string>`coalesce(sum(${payments.amount}), 0)`,
        })
        .from(payments)
        .innerJoin(vouchers, eq(vouchers.id, payments.voucherId))
        .where(
          and(
            inArray(vouchers.branchId, branchIds),
            eq(payments.isReversed, false),
            between(payments.paymentDate, start, end),
          ),
        ),
      ctx.db
        .select({
          total: sql<string>`coalesce(sum(${vouchers.payableAmount} - ${vouchers.paidAmount}), 0)`,
        })
        .from(vouchers)
        .where(
          and(
            inArray(vouchers.branchId, branchIds),
            sql`${vouchers.status} not in ('paid', 'cancelled')`,
          ),
        ),
      ctx.db
        .select({
          n: sql<string>`count(distinct ${vouchers.studentId})`,
        })
        .from(vouchers)
        .where(
          and(
            inArray(vouchers.branchId, branchIds),
            sql`${vouchers.status} not in ('paid', 'cancelled')`,
            sql`${vouchers.dueDate} < current_date`,
          ),
        ),
    ]);

    return {
      totalBranches,
      activeBranches,
      totalStudents: Number(studentsRow[0]?.n ?? 0),
      totalStaff: Number(staffRow[0]?.n ?? 0),
      totalActiveInquiries: Number(inquiriesRow[0]?.n ?? 0),
      thisMonthCollection: Number(collectedRow[0]?.total ?? 0),
      thisMonthPending: Number(pendingRow[0]?.total ?? 0),
      totalDefaulters: Number(defaultersRow[0]?.n ?? 0),
    };
  }),

  perBranchStats: tenantProcedure.query(async ({ ctx }) => {
    requireOwner(ctx.currentMembership.role);
    const institutionId = ctx.currentInstitution.id;
    const { start, end } = monthBounds();

    const branchRows = await ctx.db
      .select({
        id: branches.id,
        name: branches.name,
        isActive: branches.isActive,
      })
      .from(branches)
      .where(eq(branches.institutionId, institutionId))
      .orderBy(asc(branches.name));

    if (branchRows.length === 0) return [];

    const branchIds = branchRows.map((b) => b.id);

    const [
      studentsByBranch,
      staffByBranch,
      collectedByBranch,
      pendingByBranch,
      defaultersByBranch,
      teachingByBranch,
    ] = await Promise.all([
      ctx.db
        .select({
          branchId: students.branchId,
          n: sql<string>`count(*)::int`.as("n"),
        })
        .from(students)
        .where(
          and(
            inArray(students.branchId, branchIds),
            eq(students.admissionStatus, "enrolled"),
          ),
        )
        .groupBy(students.branchId),
      ctx.db
        .select({
          branchId: staff.branchId,
          n: sql<string>`count(*)::int`.as("n"),
        })
        .from(staff)
        .where(
          and(
            eq(staff.institutionId, institutionId),
            eq(staff.employmentStatus, "active"),
          ),
        )
        .groupBy(staff.branchId),
      ctx.db
        .select({
          branchId: vouchers.branchId,
          total: sql<string>`coalesce(sum(${payments.amount}), 0)`.as(
            "total",
          ),
        })
        .from(payments)
        .innerJoin(vouchers, eq(vouchers.id, payments.voucherId))
        .where(
          and(
            inArray(vouchers.branchId, branchIds),
            eq(payments.isReversed, false),
            between(payments.paymentDate, start, end),
          ),
        )
        .groupBy(vouchers.branchId),
      ctx.db
        .select({
          branchId: vouchers.branchId,
          total: sql<string>`coalesce(sum(${vouchers.payableAmount} - ${vouchers.paidAmount}), 0)`.as(
            "total",
          ),
        })
        .from(vouchers)
        .where(
          and(
            inArray(vouchers.branchId, branchIds),
            sql`${vouchers.status} not in ('paid', 'cancelled')`,
          ),
        )
        .groupBy(vouchers.branchId),
      ctx.db
        .select({
          branchId: vouchers.branchId,
          n: sql<string>`count(distinct ${vouchers.studentId})`.as("n"),
        })
        .from(vouchers)
        .where(
          and(
            inArray(vouchers.branchId, branchIds),
            sql`${vouchers.status} not in ('paid', 'cancelled')`,
            sql`${vouchers.dueDate} < current_date`,
          ),
        )
        .groupBy(vouchers.branchId),
      ctx.db
        .select({
          branchId: staff.branchId,
          isTeaching: staff.isTeaching,
          n: sql<string>`count(*)::int`.as("n"),
        })
        .from(staff)
        .where(
          and(
            eq(staff.institutionId, institutionId),
            eq(staff.employmentStatus, "active"),
          ),
        )
        .groupBy(staff.branchId, staff.isTeaching),
    ]);

    const studentMap = new Map<string, number>();
    for (const r of studentsByBranch)
      if (r.branchId) studentMap.set(r.branchId, Number(r.n));
    const staffMap = new Map<string, number>();
    for (const r of staffByBranch)
      if (r.branchId) staffMap.set(r.branchId, Number(r.n));
    const collectedMap = new Map<string, number>();
    for (const r of collectedByBranch)
      if (r.branchId) collectedMap.set(r.branchId, Number(r.total));
    const pendingMap = new Map<string, number>();
    for (const r of pendingByBranch)
      if (r.branchId) pendingMap.set(r.branchId, Number(r.total));
    const defaultersMap = new Map<string, number>();
    for (const r of defaultersByBranch)
      if (r.branchId) defaultersMap.set(r.branchId, Number(r.n));
    const teachingMap = new Map<string, { teaching: number; nonTeaching: number }>();
    for (const r of teachingByBranch) {
      if (!r.branchId) continue;
      const cur =
        teachingMap.get(r.branchId) ?? { teaching: 0, nonTeaching: 0 };
      if (r.isTeaching) cur.teaching += Number(r.n);
      else cur.nonTeaching += Number(r.n);
      teachingMap.set(r.branchId, cur);
    }

    return branchRows.map((b) => ({
      branchId: b.id,
      branchName: b.name,
      isActive: b.isActive,
      studentsCount: studentMap.get(b.id) ?? 0,
      staffCount: staffMap.get(b.id) ?? 0,
      teachingCount: teachingMap.get(b.id)?.teaching ?? 0,
      nonTeachingCount: teachingMap.get(b.id)?.nonTeaching ?? 0,
      thisMonthCollection: collectedMap.get(b.id) ?? 0,
      thisMonthPending: pendingMap.get(b.id) ?? 0,
      defaultersCount: defaultersMap.get(b.id) ?? 0,
    }));
  }),

  collectionTrend: tenantProcedure
    .input(
      z
        .object({ days: z.number().int().min(1).max(365).default(30) })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      requireOwner(ctx.currentMembership.role);
      const days = input?.days ?? 30;
      const institutionId = ctx.currentInstitution.id;

      const now = new Date();
      const start = new Date(now);
      start.setDate(start.getDate() - (days - 1));
      const startIso = isoDate(start);
      const endIso = isoDate(now);

      const branchRows = await ctx.db
        .select({ id: branches.id })
        .from(branches)
        .where(eq(branches.institutionId, institutionId));
      const branchIds = branchRows.map((b) => b.id);
      if (branchIds.length === 0) return [] as { date: string; amount: number }[];

      const rows = await ctx.db
        .select({
          day: payments.paymentDate,
          total: sql<string>`coalesce(sum(${payments.amount}), 0)`,
        })
        .from(payments)
        .innerJoin(vouchers, eq(vouchers.id, payments.voucherId))
        .where(
          and(
            inArray(vouchers.branchId, branchIds),
            eq(payments.isReversed, false),
            between(payments.paymentDate, startIso, endIso),
          ),
        )
        .groupBy(payments.paymentDate)
        .orderBy(asc(payments.paymentDate));

      const byDay = new Map<string, number>();
      for (const r of rows) {
        byDay.set(r.day as unknown as string, Number(r.total));
      }

      // Fill the gap days with zeros so the chart renders a continuous
      // x-axis even when the institution doesn't post a payment every
      // single day.
      const out: { date: string; amount: number }[] = [];
      for (let i = 0; i < days; i++) {
        const d = new Date(start);
        d.setDate(start.getDate() + i);
        const key = isoDate(d);
        out.push({ date: key, amount: byDay.get(key) ?? 0 });
      }
      return out;
    }),
});
