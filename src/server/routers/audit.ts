// Audit log router. Reads only — writes happen via @/lib/audit.logAction
// from inside other mutations. Owner role required for all reads
// because the log can carry sensitive entity labels (student names,
// fee amounts).
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, gte, ilike, lte, or, sql } from "drizzle-orm";
import { router, tenantProcedure } from "../trpc";
import { auditLogs } from "@/db/schema/audit";
import { branches } from "@/db/schema/branches";
import { users } from "@/db/schema/auth";
import type { Role } from "@/lib/permissions";

function requireOwner(role: Role | string): void {
  if (role !== "owner") {
    throw new TRPCError({ code: "FORBIDDEN", message: "Owner role required." });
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
});

function escapeCsvCell(value: string): string {
  if (value.includes(",") || value.includes('"') || value.includes("\n")) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}
