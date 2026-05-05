// Branch router. Used by the owner shell's branch switcher AND the
// /settings/branches admin page. Reads available to anyone with
// view_dashboard (effectively any active member); mutations gated by
// manage_branches. Owners and platform admins are the only roles that
// hold manage_branches in the current matrix.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, asc, count, eq, ne } from "drizzle-orm";
import { router, tenantProcedure } from "../trpc";
import { branches } from "@/db/schema/branches";
import { memberships } from "@/db/schema/memberships";
import { users } from "@/db/schema/auth";
import { requirePermission, type Role } from "@/lib/permissions";
import { logAction } from "@/lib/audit";

const codeSchema = z
  .string()
  .trim()
  .min(2)
  .max(10)
  .regex(/^[A-Z0-9]+$/, "Uppercase letters and digits only");

// Initials of each word, uppercase, max 4 chars. "Johar Town Campus" → "JTC".
function deriveCode(name: string): string {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("")
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 4);
  return initials || "BR";
}

// Pick a code that doesn't collide with any existing branch in this
// institution. We append a numeric suffix on conflict ("JT" → "JT2").
async function pickUniqueCode(
  database: typeof import("@/db").db,
  institutionId: string,
  base: string,
): Promise<string> {
  const taken = new Set(
    (
      await database
        .select({ code: branches.code })
        .from(branches)
        .where(eq(branches.institutionId, institutionId))
    ).map((r) => r.code),
  );
  if (!taken.has(base)) return base;
  for (let i = 2; i < 100; i++) {
    const candidate = `${base}${i}`.slice(0, 10);
    if (!taken.has(candidate)) return candidate;
  }
  return `${base}${Math.floor(Math.random() * 9000) + 1000}`.slice(0, 10);
}

async function getBranchInTenant(
  database: typeof import("@/db").db,
  institutionId: string,
  branchId: string,
) {
  const [row] = await database
    .select()
    .from(branches)
    .where(and(eq(branches.id, branchId), eq(branches.institutionId, institutionId)))
    .limit(1);
  return row ?? null;
}

async function ensureMember(
  database: typeof import("@/db").db,
  institutionId: string,
  userId: string,
): Promise<void> {
  const [m] = await database
    .select({ id: memberships.id })
    .from(memberships)
    .where(
      and(
        eq(memberships.userId, userId),
        eq(memberships.institutionId, institutionId),
        eq(memberships.isActive, true),
      ),
    )
    .limit(1);
  if (!m) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Head user must be an active member of this institution.",
    });
  }
}

export const branchRouter = router({
  list: tenantProcedure
    .input(z.object({ includeInactive: z.boolean().default(false) }).optional())
    .query(async ({ ctx, input }) => {
      const includeInactive = input?.includeInactive ?? false;
      const conditions = [eq(branches.institutionId, ctx.currentInstitution.id)];
      if (!includeInactive) conditions.push(eq(branches.isActive, true));

      const rows = await ctx.db
        .select({
          branch: branches,
          head: { id: users.id, name: users.name, email: users.email, image: users.image },
        })
        .from(branches)
        .leftJoin(users, eq(branches.headUserId, users.id))
        .where(and(...conditions))
        .orderBy(asc(branches.name));

      // Sort head office to the top regardless of name; everything else
      // alphabetical from the orderBy above.
      return rows.sort(
        (a, b) => Number(b.branch.isHeadOffice) - Number(a.branch.isHeadOffice),
      );
    }),

  get: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      const branch = await getBranchInTenant(ctx.db, ctx.currentInstitution.id, input.id);
      if (!branch) throw new TRPCError({ code: "NOT_FOUND" });
      return branch;
    }),

  create: tenantProcedure
    .input(
      z.object({
        name: z.string().trim().min(2).max(80),
        code: codeSchema.optional(),
        address: z.string().trim().max(500).optional().or(z.literal("")),
        phone: z.string().trim().max(40).optional().or(z.literal("")),
        email: z.string().email().optional().or(z.literal("")),
        headUserId: z.string().min(1).nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_branches");

      if (input.headUserId) {
        await ensureMember(ctx.db, ctx.currentInstitution.id, input.headUserId);
      }

      const code = input.code
        ? input.code
        : await pickUniqueCode(
            ctx.db,
            ctx.currentInstitution.id,
            deriveCode(input.name),
          );

      const [created] = await ctx.db
        .insert(branches)
        .values({
          institutionId: ctx.currentInstitution.id,
          name: input.name,
          code,
          address: input.address || null,
          phone: input.phone || null,
          email: input.email || null,
          headUserId: input.headUserId ?? null,
          isHeadOffice: false,
          isActive: true,
        })
        .returning();
      if (created) {
        await logAction({
          ctx,
          action: "branch.created",
          entityType: "branch",
          entityId: created.id,
          entityLabel: created.name,
          branchId: created.id,
        });
      }
      return created;
    }),

  update: tenantProcedure
    .input(
      z.object({
        id: z.string().min(1),
        name: z.string().trim().min(2).max(80).optional(),
        code: codeSchema.optional(),
        address: z.string().trim().max(500).nullable().optional(),
        phone: z.string().trim().max(40).nullable().optional(),
        email: z.string().email().nullable().optional().or(z.literal("")),
        headUserId: z.string().min(1).nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_branches");

      const existing = await getBranchInTenant(ctx.db, ctx.currentInstitution.id, input.id);
      if (!existing) throw new TRPCError({ code: "NOT_FOUND" });

      if (input.code && input.code !== existing.code) {
        // Per-institution uniqueness on rename.
        const [conflict] = await ctx.db
          .select({ id: branches.id })
          .from(branches)
          .where(
            and(
              eq(branches.institutionId, ctx.currentInstitution.id),
              eq(branches.code, input.code),
              ne(branches.id, existing.id),
            ),
          )
          .limit(1);
        if (conflict) {
          throw new TRPCError({ code: "CONFLICT", message: "Code already used by another branch." });
        }
      }

      if (input.headUserId) {
        await ensureMember(ctx.db, ctx.currentInstitution.id, input.headUserId);
      }

      const emailValue =
        input.email === undefined ? undefined : input.email === "" ? null : input.email;

      const [updated] = await ctx.db
        .update(branches)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.code !== undefined ? { code: input.code } : {}),
          ...(input.address !== undefined ? { address: input.address || null } : {}),
          ...(input.phone !== undefined ? { phone: input.phone || null } : {}),
          ...(emailValue !== undefined ? { email: emailValue } : {}),
          ...(input.headUserId !== undefined ? { headUserId: input.headUserId } : {}),
          updatedAt: new Date(),
        })
        .where(eq(branches.id, input.id))
        .returning();
      if (updated) {
        await logAction({
          ctx,
          action: "branch.updated",
          entityType: "branch",
          entityId: updated.id,
          entityLabel: updated.name,
          branchId: updated.id,
        });
      }
      return updated;
    }),

  deactivate: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_branches");

      const existing = await getBranchInTenant(ctx.db, ctx.currentInstitution.id, input.id);
      if (!existing) throw new TRPCError({ code: "NOT_FOUND" });
      if (existing.isHeadOffice) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Cannot deactivate the head office." });
      }

      const [{ activeCount }] = await ctx.db
        .select({ activeCount: count() })
        .from(branches)
        .where(
          and(
            eq(branches.institutionId, ctx.currentInstitution.id),
            eq(branches.isActive, true),
          ),
        );
      if (Number(activeCount) <= 1) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Cannot deactivate the only active branch.",
        });
      }

      const [updated] = await ctx.db
        .update(branches)
        .set({ isActive: false, updatedAt: new Date() })
        .where(eq(branches.id, input.id))
        .returning();
      return updated;
    }),

  activate: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_branches");

      const existing = await getBranchInTenant(ctx.db, ctx.currentInstitution.id, input.id);
      if (!existing) throw new TRPCError({ code: "NOT_FOUND" });

      const [updated] = await ctx.db
        .update(branches)
        .set({ isActive: true, updatedAt: new Date() })
        .where(eq(branches.id, input.id))
        .returning();
      return updated;
    }),

  setHead: tenantProcedure
    .input(
      z.object({
        id: z.string().min(1),
        headUserId: z.string().min(1).nullable(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_branches");

      const existing = await getBranchInTenant(ctx.db, ctx.currentInstitution.id, input.id);
      if (!existing) throw new TRPCError({ code: "NOT_FOUND" });

      if (input.headUserId) {
        await ensureMember(ctx.db, ctx.currentInstitution.id, input.headUserId);
      }

      const [updated] = await ctx.db
        .update(branches)
        .set({ headUserId: input.headUserId, updatedAt: new Date() })
        .where(eq(branches.id, input.id))
        .returning();
      return updated;
    }),
});
