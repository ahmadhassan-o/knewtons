// Audit log router. Reads only — writes happen via @/lib/audit.logAction
// from inside other mutations.
//
// Two read tiers:
//   • Owner-scoped (`list` / `getStats` / `listFilters` / `exportCsv`)
//     — institution-wide, owner role only. Powers /dashboard/audit.
//   • Branch-scoped (`listForBranch` / `getStatsForBranch` /
//     `exportCsvForBranch` / `recentActivityForBranch`) — any active
//     member of the branch's institution who can access that branch.
//     Powers /branches/<id>/audit + the recent-activity card on the
//     branch summary.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import {
  and,
  desc,
  eq,
  gte,
  ilike,
  isNull,
  lte,
  or,
  sql,
} from "drizzle-orm";
import { router, tenantProcedure } from "../trpc";
import { auditLogs } from "@/db/schema/audit";
import { branches } from "@/db/schema/branches";
import { memberships } from "@/db/schema/memberships";
import { users } from "@/db/schema/auth";
import type { Role } from "@/lib/permissions";

function requireOwner(role: Role | string): void {
  if (role !== "owner") {
    throw new TRPCError({ code: "FORBIDDEN", message: "Owner role required." });
  }
}

// Branch-audit reads are open to any active member of the branch's
// institution who can access that branch — owners, institution-wide
// memberships, and branch-scoped memberships all pass. Mirrors
// gateBranchAccess so the API + page surfaces share one access model.
async function ensureBranchReadAccess(
  database: typeof import("@/db").db,
  institutionId: string,
  userId: string,
  isPlatformAdmin: boolean,
  role: Role | string,
  branchId: string,
): Promise<void> {
  const [branch] = await database
    .select({ id: branches.id })
    .from(branches)
    .where(
      and(
        eq(branches.id, branchId),
        eq(branches.institutionId, institutionId),
      ),
    )
    .limit(1);
  if (!branch) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Branch not found." });
  }
  if (isPlatformAdmin || role === "owner") return;
  const [m] = await database
    .select({ branchId: memberships.branchId })
    .from(memberships)
    .where(
      and(
        eq(memberships.userId, userId),
        eq(memberships.institutionId, institutionId),
        eq(memberships.isActive, true),
        or(
          eq(memberships.branchId, branchId),
          isNull(memberships.branchId),
        )!,
      ),
    )
    .limit(1);
  if (!m) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "You don't have access to this branch's audit log.",
    });
  }
}

const filterSchema = z.object({
  branchId: z.string().min(1).optional(),
  userId: z.string().min(1).optional(),
  entityType: z.string().min(1).optional(),
  action: z.string().min(1).optional(),
  fromDate: z.coerce.date().optional(),
  toDate: z.coerce.date().optional(),
  search: z.string().trim().min(1).max(100).optional(),
});

function buildWhere(
  institutionId: string,
  input: z.infer<typeof filterSchema>,
) {
  const conds = [eq(auditLogs.institutionId, institutionId)];
  if (input.branchId) conds.push(eq(auditLogs.branchId, input.branchId));
  if (input.userId) conds.push(eq(auditLogs.userId, input.userId));
  if (input.entityType)
    conds.push(eq(auditLogs.entityType, input.entityType));
  if (input.action) conds.push(eq(auditLogs.action, input.action));
  if (input.fromDate) conds.push(gte(auditLogs.createdAt, input.fromDate));
  if (input.toDate) conds.push(lte(auditLogs.createdAt, input.toDate));
  if (input.search) {
    const pattern = `%${input.search}%`;
    const fragment = or(
      ilike(auditLogs.action, pattern),
      ilike(auditLogs.entityLabel, pattern),
      ilike(auditLogs.userEmail, pattern),
    );
    if (fragment) conds.push(fragment);
  }
  return and(...conds);
}

export const auditRouter = router({
  list: tenantProcedure
    .input(
      filterSchema.extend({
        limit: z.number().int().min(1).max(200).default(50),
        offset: z.number().int().min(0).default(0),
      }),
    )
    .query(async ({ ctx, input }) => {
      requireOwner(ctx.currentMembership.role);
      const where = buildWhere(ctx.currentInstitution.id, input);

      const [rows, totalRow] = await Promise.all([
        ctx.db
          .select({
            log: auditLogs,
            branchName: branches.name,
            userName: users.name,
          })
          .from(auditLogs)
          .leftJoin(branches, eq(branches.id, auditLogs.branchId))
          .leftJoin(users, eq(users.id, auditLogs.userId))
          .where(where)
          .orderBy(desc(auditLogs.createdAt))
          .limit(input.limit)
          .offset(input.offset),
        ctx.db
          .select({ n: sql<string>`count(*)::int` })
          .from(auditLogs)
          .where(where),
      ]);

      return {
        rows: rows.map((r) => ({
          ...r.log,
          branchName: r.branchName,
          userName: r.userName,
        })),
        total: Number(totalRow[0]?.n ?? 0),
      };
    }),

  getStats: tenantProcedure
    .input(
      z.object({
        fromDate: z.coerce.date().optional(),
        toDate: z.coerce.date().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      requireOwner(ctx.currentMembership.role);
      const conds = [eq(auditLogs.institutionId, ctx.currentInstitution.id)];
      if (input.fromDate) conds.push(gte(auditLogs.createdAt, input.fromDate));
      if (input.toDate) conds.push(lte(auditLogs.createdAt, input.toDate));

      const rows = await ctx.db
        .select({
          action: auditLogs.action,
          n: sql<string>`count(*)::int`.as("n"),
        })
        .from(auditLogs)
        .where(and(...conds))
        .groupBy(auditLogs.action)
        .orderBy(sql`count(*) desc`);

      return rows.map((r) => ({ action: r.action, count: Number(r.n) }));
    }),

  // Filter helpers — small endpoints so the UI can populate the
  // branch / user / action selects without re-fetching the full list.
  listFilters: tenantProcedure.query(async ({ ctx }) => {
    requireOwner(ctx.currentMembership.role);
    const [branchRows, userRows, actionRows] = await Promise.all([
      ctx.db
        .select({ id: branches.id, name: branches.name })
        .from(branches)
        .where(eq(branches.institutionId, ctx.currentInstitution.id)),
      ctx.db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
        })
        .from(users)
        .innerJoin(auditLogs, eq(auditLogs.userId, users.id))
        .where(eq(auditLogs.institutionId, ctx.currentInstitution.id))
        .groupBy(users.id, users.name, users.email),
      ctx.db
        .select({ action: auditLogs.action })
        .from(auditLogs)
        .where(eq(auditLogs.institutionId, ctx.currentInstitution.id))
        .groupBy(auditLogs.action),
    ]);
    return {
      branches: branchRows,
      users: userRows,
      actions: actionRows.map((r) => r.action),
    };
  }),

  exportCsv: tenantProcedure
    .input(filterSchema)
    .query(async ({ ctx, input }) => {
      requireOwner(ctx.currentMembership.role);
      const where = buildWhere(ctx.currentInstitution.id, input);
      const rows = await ctx.db
        .select({
          log: auditLogs,
          branchName: branches.name,
          userName: users.name,
        })
        .from(auditLogs)
        .leftJoin(branches, eq(branches.id, auditLogs.branchId))
        .leftJoin(users, eq(users.id, auditLogs.userId))
        .where(where)
        .orderBy(desc(auditLogs.createdAt))
        .limit(10_000);

      const header = [
        "When",
        "User",
        "Email",
        "Role",
        "Action",
        "Entity Type",
        "Entity Label",
        "Branch",
        "IP",
      ];
      const lines = rows.map((r) =>
        [
          r.log.createdAt.toISOString(),
          r.userName ?? "",
          r.log.userEmail ?? "",
          r.log.userRole ?? "",
          r.log.action,
          r.log.entityType ?? "",
          r.log.entityLabel ?? "",
          r.branchName ?? "",
          r.log.ipAddress ?? "",
        ]
          .map(escapeCsvCell)
          .join(","),
      );
      return [header.join(","), ...lines].join("\n");
    }),

  // -------- Branch-scoped reads --------
  // Same shape as `list` but with a forced branchId filter and a
  // permissive access check (any active member of the branch). The UI
  // never needs to expose a branch picker since it's already scoped.
  listForBranch: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        userId: z.string().min(1).optional(),
        entityType: z.string().min(1).optional(),
        action: z.string().min(1).optional(),
        fromDate: z.coerce.date().optional(),
        toDate: z.coerce.date().optional(),
        search: z.string().trim().min(1).max(100).optional(),
        limit: z.number().int().min(1).max(200).default(50),
        offset: z.number().int().min(0).default(0),
      }),
    )
    .query(async ({ ctx, input }) => {
      const [u] = await ctx.db
        .select({ isPlatformAdmin: users.isPlatformAdmin })
        .from(users)
        .where(eq(users.id, ctx.user.id))
        .limit(1);
      await ensureBranchReadAccess(
        ctx.db,
        ctx.currentInstitution.id,
        ctx.user.id,
        !!u?.isPlatformAdmin,
        ctx.currentMembership.role,
        input.branchId,
      );

      const conds = [
        eq(auditLogs.institutionId, ctx.currentInstitution.id),
        eq(auditLogs.branchId, input.branchId),
      ];
      if (input.userId) conds.push(eq(auditLogs.userId, input.userId));
      if (input.entityType)
        conds.push(eq(auditLogs.entityType, input.entityType));
      if (input.action) conds.push(eq(auditLogs.action, input.action));
      if (input.fromDate)
        conds.push(gte(auditLogs.createdAt, input.fromDate));
      if (input.toDate) conds.push(lte(auditLogs.createdAt, input.toDate));
      if (input.search) {
        const pattern = `%${input.search}%`;
        const fragment = or(
          ilike(auditLogs.action, pattern),
          ilike(auditLogs.entityLabel, pattern),
          ilike(auditLogs.userEmail, pattern),
        );
        if (fragment) conds.push(fragment);
      }
      const where = and(...conds);

      const [rows, totalRow] = await Promise.all([
        ctx.db
          .select({
            log: auditLogs,
            branchName: branches.name,
            userName: users.name,
          })
          .from(auditLogs)
          .leftJoin(branches, eq(branches.id, auditLogs.branchId))
          .leftJoin(users, eq(users.id, auditLogs.userId))
          .where(where)
          .orderBy(desc(auditLogs.createdAt))
          .limit(input.limit)
          .offset(input.offset),
        ctx.db
          .select({ n: sql<string>`count(*)::int` })
          .from(auditLogs)
          .where(where),
      ]);

      return {
        rows: rows.map((r) => ({
          ...r.log,
          branchName: r.branchName,
          userName: r.userName,
        })),
        total: Number(totalRow[0]?.n ?? 0),
      };
    }),

  getStatsForBranch: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        fromDate: z.coerce.date().optional(),
        toDate: z.coerce.date().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const [u] = await ctx.db
        .select({ isPlatformAdmin: users.isPlatformAdmin })
        .from(users)
        .where(eq(users.id, ctx.user.id))
        .limit(1);
      await ensureBranchReadAccess(
        ctx.db,
        ctx.currentInstitution.id,
        ctx.user.id,
        !!u?.isPlatformAdmin,
        ctx.currentMembership.role,
        input.branchId,
      );

      const conds = [
        eq(auditLogs.institutionId, ctx.currentInstitution.id),
        eq(auditLogs.branchId, input.branchId),
      ];
      if (input.fromDate)
        conds.push(gte(auditLogs.createdAt, input.fromDate));
      if (input.toDate) conds.push(lte(auditLogs.createdAt, input.toDate));

      const rows = await ctx.db
        .select({
          action: auditLogs.action,
          n: sql<string>`count(*)::int`.as("n"),
        })
        .from(auditLogs)
        .where(and(...conds))
        .groupBy(auditLogs.action)
        .orderBy(sql`count(*) desc`);
      return rows.map((r) => ({ action: r.action, count: Number(r.n) }));
    }),

  // Branch-scoped filter helpers — only users + actions that have
  // touched this branch show up so the dropdowns stay tight.
  listFiltersForBranch: tenantProcedure
    .input(z.object({ branchId: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      const [u] = await ctx.db
        .select({ isPlatformAdmin: users.isPlatformAdmin })
        .from(users)
        .where(eq(users.id, ctx.user.id))
        .limit(1);
      await ensureBranchReadAccess(
        ctx.db,
        ctx.currentInstitution.id,
        ctx.user.id,
        !!u?.isPlatformAdmin,
        ctx.currentMembership.role,
        input.branchId,
      );

      const [userRows, actionRows] = await Promise.all([
        ctx.db
          .select({
            id: users.id,
            name: users.name,
            email: users.email,
          })
          .from(users)
          .innerJoin(auditLogs, eq(auditLogs.userId, users.id))
          .where(
            and(
              eq(auditLogs.institutionId, ctx.currentInstitution.id),
              eq(auditLogs.branchId, input.branchId),
            ),
          )
          .groupBy(users.id, users.name, users.email),
        ctx.db
          .select({ action: auditLogs.action })
          .from(auditLogs)
          .where(
            and(
              eq(auditLogs.institutionId, ctx.currentInstitution.id),
              eq(auditLogs.branchId, input.branchId),
            ),
          )
          .groupBy(auditLogs.action),
      ]);
      return {
        users: userRows,
        actions: actionRows.map((r) => r.action),
      };
    }),

  exportCsvForBranch: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        userId: z.string().min(1).optional(),
        entityType: z.string().min(1).optional(),
        action: z.string().min(1).optional(),
        fromDate: z.coerce.date().optional(),
        toDate: z.coerce.date().optional(),
        search: z.string().trim().min(1).max(100).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const [u] = await ctx.db
        .select({ isPlatformAdmin: users.isPlatformAdmin })
        .from(users)
        .where(eq(users.id, ctx.user.id))
        .limit(1);
      await ensureBranchReadAccess(
        ctx.db,
        ctx.currentInstitution.id,
        ctx.user.id,
        !!u?.isPlatformAdmin,
        ctx.currentMembership.role,
        input.branchId,
      );

      const conds = [
        eq(auditLogs.institutionId, ctx.currentInstitution.id),
        eq(auditLogs.branchId, input.branchId),
      ];
      if (input.userId) conds.push(eq(auditLogs.userId, input.userId));
      if (input.entityType)
        conds.push(eq(auditLogs.entityType, input.entityType));
      if (input.action) conds.push(eq(auditLogs.action, input.action));
      if (input.fromDate)
        conds.push(gte(auditLogs.createdAt, input.fromDate));
      if (input.toDate) conds.push(lte(auditLogs.createdAt, input.toDate));
      if (input.search) {
        const pattern = `%${input.search}%`;
        const fragment = or(
          ilike(auditLogs.action, pattern),
          ilike(auditLogs.entityLabel, pattern),
          ilike(auditLogs.userEmail, pattern),
        );
        if (fragment) conds.push(fragment);
      }

      const rows = await ctx.db
        .select({
          log: auditLogs,
          branchName: branches.name,
          userName: users.name,
        })
        .from(auditLogs)
        .leftJoin(branches, eq(branches.id, auditLogs.branchId))
        .leftJoin(users, eq(users.id, auditLogs.userId))
        .where(and(...conds))
        .orderBy(desc(auditLogs.createdAt))
        .limit(10_000);

      const header = [
        "When",
        "User",
        "Email",
        "Role",
        "Action",
        "Entity Type",
        "Entity Label",
        "Branch",
        "IP",
      ];
      const lines = rows.map((r) =>
        [
          r.log.createdAt.toISOString(),
          r.userName ?? "",
          r.log.userEmail ?? "",
          r.log.userRole ?? "",
          r.log.action,
          r.log.entityType ?? "",
          r.log.entityLabel ?? "",
          r.branchName ?? "",
          r.log.ipAddress ?? "",
        ]
          .map(escapeCsvCell)
          .join(","),
      );
      return [header.join(","), ...lines].join("\n");
    }),

  // Light read used by the recent-activity card on /branches/<id>/summary.
  // Drops the count + filter joins for speed; the card just needs the
  // last N rows ordered by recency.
  recentActivityForBranch: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        limit: z.number().int().min(1).max(50).default(20),
      }),
    )
    .query(async ({ ctx, input }) => {
      const [u] = await ctx.db
        .select({ isPlatformAdmin: users.isPlatformAdmin })
        .from(users)
        .where(eq(users.id, ctx.user.id))
        .limit(1);
      await ensureBranchReadAccess(
        ctx.db,
        ctx.currentInstitution.id,
        ctx.user.id,
        !!u?.isPlatformAdmin,
        ctx.currentMembership.role,
        input.branchId,
      );

      const rows = await ctx.db
        .select({
          log: auditLogs,
          userName: users.name,
        })
        .from(auditLogs)
        .leftJoin(users, eq(users.id, auditLogs.userId))
        .where(
          and(
            eq(auditLogs.institutionId, ctx.currentInstitution.id),
            eq(auditLogs.branchId, input.branchId),
          ),
        )
        .orderBy(desc(auditLogs.createdAt))
        .limit(input.limit);

      return rows.map((r) => ({ ...r.log, userName: r.userName }));
    }),
});

function escapeCsvCell(value: string): string {
  if (value.includes(",") || value.includes('"') || value.includes("\n")) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}
