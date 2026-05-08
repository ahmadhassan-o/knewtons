// Owner-facing aggregate read APIs. Powers the cross-branch widgets on
// /dashboard and the per-branch table beneath. Owner role only — these
// queries roll up data across every branch in the institution.
import { z } from "zod";
import { and, asc, between, eq, inArray, isNull, sql } from "drizzle-orm";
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
            isNull(students.deletedAt),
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
            isNull(students.deletedAt),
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

  branchComparison: tenantProcedure
    .input(
      z.object({
        period: z.enum(["today", "week", "month", "quarter"]).default("month"),
      }),
    )
    .query(async ({ ctx, input }) => {
      requireOwner(ctx.currentMembership.role);
      const institutionId = ctx.currentInstitution.id;

      const now = new Date();
      const todayIso = isoDate(now);
      const periodStart = new Date(now);
      if (input.period === "today") {
        // start = today
      } else if (input.period === "week") {
        periodStart.setDate(now.getDate() - 6);
      } else if (input.period === "month") {
        periodStart.setMonth(now.getMonth() - 1);
        periodStart.setDate(periodStart.getDate() + 1);
      } else {
        periodStart.setMonth(now.getMonth() - 3);
        periodStart.setDate(periodStart.getDate() + 1);
      }
      const periodStartIso = isoDate(periodStart);

      const branchRows = await ctx.db
        .select({ id: branches.id, name: branches.name, isActive: branches.isActive })
        .from(branches)
        .where(
          and(
            eq(branches.institutionId, institutionId),
            eq(branches.isActive, true),
          ),
        )
        .orderBy(asc(branches.name));
      if (branchRows.length === 0) return [];
      const branchIds = branchRows.map((b) => b.id);

      const [
        studentsBy,
        staffBy,
        todayCollectedBy,
        periodCollectedBy,
        defaultersBy,
        inquiriesAllBy,
        inquiriesAdmittedBy,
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
            total: sql<string>`coalesce(sum(${payments.amount}), 0)`.as("total"),
          })
          .from(payments)
          .innerJoin(vouchers, eq(vouchers.id, payments.voucherId))
          .where(
            and(
              inArray(vouchers.branchId, branchIds),
              eq(payments.isReversed, false),
              eq(payments.paymentDate, todayIso),
            ),
          )
          .groupBy(vouchers.branchId),
        ctx.db
          .select({
            branchId: vouchers.branchId,
            total: sql<string>`coalesce(sum(${payments.amount}), 0)`.as("total"),
          })
          .from(payments)
          .innerJoin(vouchers, eq(vouchers.id, payments.voucherId))
          .where(
            and(
              inArray(vouchers.branchId, branchIds),
              eq(payments.isReversed, false),
              between(payments.paymentDate, periodStartIso, todayIso),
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
            branchId: admissionInquiries.branchId,
            n: sql<string>`count(*)::int`.as("n"),
          })
          .from(admissionInquiries)
          .where(
            and(
              inArray(admissionInquiries.branchId, branchIds),
              sql`${admissionInquiries.createdAt} >= ${periodStartIso}::date`,
            ),
          )
          .groupBy(admissionInquiries.branchId),
        ctx.db
          .select({
            branchId: admissionInquiries.branchId,
            n: sql<string>`count(*)::int`.as("n"),
          })
          .from(admissionInquiries)
          .where(
            and(
              inArray(admissionInquiries.branchId, branchIds),
              eq(admissionInquiries.status, "admitted"),
              sql`${admissionInquiries.createdAt} >= ${periodStartIso}::date`,
            ),
          )
          .groupBy(admissionInquiries.branchId),
      ]);

      const studentsM = new Map<string, number>();
      for (const r of studentsBy) if (r.branchId) studentsM.set(r.branchId, Number(r.n));
      const staffM = new Map<string, number>();
      for (const r of staffBy) if (r.branchId) staffM.set(r.branchId, Number(r.n));
      const todayM = new Map<string, number>();
      for (const r of todayCollectedBy)
        if (r.branchId) todayM.set(r.branchId, Number(r.total));
      const periodM = new Map<string, number>();
      for (const r of periodCollectedBy)
        if (r.branchId) periodM.set(r.branchId, Number(r.total));
      const defM = new Map<string, number>();
      for (const r of defaultersBy)
        if (r.branchId) defM.set(r.branchId, Number(r.n));
      const inqAllM = new Map<string, number>();
      for (const r of inquiriesAllBy)
        if (r.branchId) inqAllM.set(r.branchId, Number(r.n));
      const inqAdmM = new Map<string, number>();
      for (const r of inquiriesAdmittedBy)
        if (r.branchId) inqAdmM.set(r.branchId, Number(r.n));

      return branchRows.map((b) => {
        const allInq = inqAllM.get(b.id) ?? 0;
        const adm = inqAdmM.get(b.id) ?? 0;
        const conversionRate = allInq > 0 ? adm / allInq : 0;
        return {
          branchId: b.id,
          branchName: b.name,
          students: studentsM.get(b.id) ?? 0,
          staff: staffM.get(b.id) ?? 0,
          attendance: null as number | null,
          todayCollection: todayM.get(b.id) ?? 0,
          periodCollection: periodM.get(b.id) ?? 0,
          defaulters: defM.get(b.id) ?? 0,
          conversionRate,
        };
      });
    }),

  branchPerformanceScore: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        period: z.enum(["today", "week", "month", "quarter"]).default("month"),
      }),
    )
    .query(async ({ ctx, input }) => {
      requireOwner(ctx.currentMembership.role);
      const institutionId = ctx.currentInstitution.id;

      const branchRows = await ctx.db
        .select({ id: branches.id })
        .from(branches)
        .where(
          and(
            eq(branches.institutionId, institutionId),
            eq(branches.isActive, true),
          ),
        );
      if (branchRows.length === 0) {
        return {
          score: 0,
          breakdown: { collection: 0, defaulters: 0, growth: 0 },
          rank: 1,
          totalBranches: 0,
        };
      }
      const branchIds = branchRows.map((b) => b.id);

      // Collection rate over the period: paid / payable for vouchers
      // issued during the period.
      const now = new Date();
      const periodStart = new Date(now);
      if (input.period === "today") {
        // start = today
      } else if (input.period === "week") {
        periodStart.setDate(now.getDate() - 6);
      } else if (input.period === "month") {
        periodStart.setMonth(now.getMonth() - 1);
        periodStart.setDate(periodStart.getDate() + 1);
      } else {
        periodStart.setMonth(now.getMonth() - 3);
        periodStart.setDate(periodStart.getDate() + 1);
      }
      const periodStartIso = isoDate(periodStart);

      const collectionByBranch = await ctx.db
        .select({
          branchId: vouchers.branchId,
          payable: sql<string>`coalesce(sum(${vouchers.payableAmount}), 0)`.as("payable"),
          paid: sql<string>`coalesce(sum(${vouchers.paidAmount}), 0)`.as("paid"),
        })
        .from(vouchers)
        .where(
          and(
            inArray(vouchers.branchId, branchIds),
            sql`${vouchers.issueDate} >= ${periodStartIso}::date`,
            sql`${vouchers.status} != 'cancelled'`,
          ),
        )
        .groupBy(vouchers.branchId);

      const studentsCount = await ctx.db
        .select({
          branchId: students.branchId,
          n: sql<string>`count(*)::int`.as("n"),
        })
        .from(students)
        .where(
          and(
            inArray(students.branchId, branchIds),
            eq(students.admissionStatus, "enrolled"),
            isNull(students.deletedAt),
          ),
        )
        .groupBy(students.branchId);

      const defaultersCount = await ctx.db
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
        .groupBy(vouchers.branchId);

      // Growth: students admitted during the period (admission_status = enrolled,
      // students.createdAt within the period window).
      const growthCount = await ctx.db
        .select({
          branchId: students.branchId,
          n: sql<string>`count(*)::int`.as("n"),
        })
        .from(students)
        .where(
          and(
            inArray(students.branchId, branchIds),
            sql`${students.createdAt} >= ${periodStartIso}::date`,
            isNull(students.deletedAt),
          ),
        )
        .groupBy(students.branchId);

      function scoreFor(branchId: string): {
        score: number;
        collection: number;
        defaulters: number;
        growth: number;
      } {
        const c = collectionByBranch.find((r) => r.branchId === branchId);
        const payable = Number(c?.payable ?? 0);
        const paid = Number(c?.paid ?? 0);
        const collectionRate = payable > 0 ? paid / payable : 1;
        const collectionScore = Math.round(Math.max(0, Math.min(1, collectionRate)) * 100);

        const total = Number(
          studentsCount.find((r) => r.branchId === branchId)?.n ?? 0,
        );
        const def = Number(
          defaultersCount.find((r) => r.branchId === branchId)?.n ?? 0,
        );
        const defRate = total > 0 ? def / total : 0;
        const defaultersScore = Math.round(
          Math.max(0, Math.min(1, 1 - defRate)) * 100,
        );

        const grew = Number(growthCount.find((r) => r.branchId === branchId)?.n ?? 0);
        // 10 new students in the period scores 100; scale linearly.
        const growthScore = Math.round(Math.min(1, grew / 10) * 100);

        const composite = Math.round(
          collectionScore * 0.5 + defaultersScore * 0.3 + growthScore * 0.2,
        );
        return {
          score: composite,
          collection: collectionScore,
          defaulters: defaultersScore,
          growth: growthScore,
        };
      }

      const all = branchIds.map((id) => ({ id, ...scoreFor(id) }));
      all.sort((a, b) => b.score - a.score);
      const idx = all.findIndex((r) => r.id === input.branchId);
      const target = all[idx];
      if (!target) {
        return {
          score: 0,
          breakdown: { collection: 0, defaulters: 0, growth: 0 },
          rank: 1,
          totalBranches: branchRows.length,
        };
      }
      return {
        score: target.score,
        breakdown: {
          collection: target.collection,
          defaulters: target.defaulters,
          growth: target.growth,
        },
        rank: idx + 1,
        totalBranches: branchRows.length,
      };
    }),

  yearOverYearTrend: tenantProcedure
    .input(z.object({ branchId: z.string().min(1).optional() }).optional())
    .query(async ({ ctx, input }) => {
      requireOwner(ctx.currentMembership.role);
      const institutionId = ctx.currentInstitution.id;

      const branchRows = await ctx.db
        .select({ id: branches.id })
        .from(branches)
        .where(eq(branches.institutionId, institutionId));
      const branchIds = input?.branchId
        ? [input.branchId]
        : branchRows.map((b) => b.id);
      if (branchIds.length === 0)
        return [] as {
          month: string;
          admissions: number;
          collection: number;
          defaulters: number;
        }[];

      // 12-month window — first day of (current - 11) months ago.
      const now = new Date();
      const start = new Date(now.getFullYear(), now.getMonth() - 11, 1);
      const startIso = isoDate(start);
      const endIso = isoDate(new Date(now.getFullYear(), now.getMonth() + 1, 0));

      const [admissions, collected, defaulters] = await Promise.all([
        ctx.db
          .select({
            month: sql<string>`to_char(${students.createdAt}, 'YYYY-MM')`.as(
              "month",
            ),
            n: sql<string>`count(*)::int`.as("n"),
          })
          .from(students)
          .where(
            and(
              inArray(students.branchId, branchIds),
              sql`${students.createdAt} >= ${startIso}::date`,
              sql`${students.createdAt} <= ${endIso}::date + interval '1 day'`,
              isNull(students.deletedAt),
            ),
          )
          .groupBy(sql`to_char(${students.createdAt}, 'YYYY-MM')`),
        ctx.db
          .select({
            month: sql<string>`to_char(${payments.paymentDate}, 'YYYY-MM')`.as(
              "month",
            ),
            total: sql<string>`coalesce(sum(${payments.amount}), 0)`.as("total"),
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
          .groupBy(sql`to_char(${payments.paymentDate}, 'YYYY-MM')`),
        ctx.db
          .select({
            month: sql<string>`to_char(${vouchers.dueDate}, 'YYYY-MM')`.as(
              "month",
            ),
            n: sql<string>`count(distinct ${vouchers.studentId})`.as("n"),
          })
          .from(vouchers)
          .where(
            and(
              inArray(vouchers.branchId, branchIds),
              sql`${vouchers.status} not in ('paid', 'cancelled')`,
              between(vouchers.dueDate, startIso, endIso),
            ),
          )
          .groupBy(sql`to_char(${vouchers.dueDate}, 'YYYY-MM')`),
      ]);

      const admMap = new Map<string, number>();
      for (const r of admissions) admMap.set(r.month, Number(r.n));
      const colMap = new Map<string, number>();
      for (const r of collected) colMap.set(r.month, Number(r.total));
      const defMap = new Map<string, number>();
      for (const r of defaulters) defMap.set(r.month, Number(r.n));

      const out: {
        month: string;
        admissions: number;
        collection: number;
        defaulters: number;
      }[] = [];
      for (let i = 0; i < 12; i++) {
        const d = new Date(start.getFullYear(), start.getMonth() + i, 1);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        out.push({
          month: key,
          admissions: admMap.get(key) ?? 0,
          collection: colMap.get(key) ?? 0,
          defaulters: defMap.get(key) ?? 0,
        });
      }
      return out;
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
