// Announcement router. Owner publishes; everyone in the institution
// reads via listForUser. Acknowledgement is one-way (no un-acknowledge)
// so the banner can hide the card after the user clicks "Got it".
//
// Targeting rules:
//   - target_branches empty → all branches.
//   - target_roles    empty → all roles.
//   - urgent priority bypasses the "already-acknowledged → hide" filter
//     so an active urgent message stays in front of the user even after
//     they've ack'd it; lower priorities collapse on ack.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import {
  router,
  tenantProcedure,
  protectedProcedure,
} from "../trpc";
import {
  announcements,
  announcementAcknowledgements,
} from "@/db/schema/announcements";
import { memberships } from "@/db/schema/memberships";
import type { Role } from "@/lib/permissions";
import { logAction } from "@/lib/audit";

function requireOwner(role: Role | string): void {
  if (role !== "owner") {
    throw new TRPCError({ code: "FORBIDDEN", message: "Owner role required." });
  }
}

const priorityEnum = z.enum(["low", "normal", "high", "urgent"]);

const ROLE_VALUES = [
  "owner",
  "branch_admin",
  "accountant",
  "receptionist",
  "academic_coordinator",
  "teacher",
  "class_teacher",
  "hr",
  "student",
  "parent",
] as const;

export const announcementRouter = router({
  listForOwner: tenantProcedure.query(async ({ ctx }) => {
    requireOwner(ctx.currentMembership.role);
    const rows = await ctx.db
      .select()
      .from(announcements)
      .where(eq(announcements.institutionId, ctx.currentInstitution.id))
      .orderBy(desc(announcements.publishedAt));

    if (rows.length === 0) return [];

    const counts = await ctx.db
      .select({
        announcementId: announcementAcknowledgements.announcementId,
        n: sql<string>`count(*)::int`.as("n"),
      })
      .from(announcementAcknowledgements)
      .where(
        inArray(
          announcementAcknowledgements.announcementId,
          rows.map((r) => r.id),
        ),
      )
      .groupBy(announcementAcknowledgements.announcementId);
    const ackMap = new Map(counts.map((c) => [c.announcementId, Number(c.n)]));

    return rows.map((r) => ({ ...r, ackCount: ackMap.get(r.id) ?? 0 }));
  }),

  listForUser: protectedProcedure.query(async ({ ctx }) => {
    if (!ctx.currentInstitution || !ctx.currentMembership) return [];
    const inst = ctx.currentInstitution;
    const m = ctx.currentMembership;

    const rows = await ctx.db
      .select()
      .from(announcements)
      .where(
        and(
          eq(announcements.institutionId, inst.id),
          eq(announcements.isActive, true),
          or(
            isNull(announcements.expiresAt),
            sql`${announcements.expiresAt} > now()`,
          )!,
        ),
      )
      .orderBy(desc(announcements.publishedAt));

    if (rows.length === 0) return [];

    // Pull the user's existing acknowledgements once so we can return an
    // `acknowledged` flag and let the client decide whether to show.
    const acks = await ctx.db
      .select({
        announcementId: announcementAcknowledgements.announcementId,
      })
      .from(announcementAcknowledgements)
      .where(
        and(
          eq(announcementAcknowledgements.userId, ctx.user.id),
          inArray(
            announcementAcknowledgements.announcementId,
            rows.map((r) => r.id),
          ),
        ),
      );
    const ackSet = new Set(acks.map((a) => a.announcementId));

    return rows
      .filter((a) => {
        if (a.targetBranches.length > 0) {
          if (!m.branchId || !a.targetBranches.includes(m.branchId))
            return false;
        }
        if (a.targetRoles.length > 0) {
          if (!a.targetRoles.includes(m.role)) return false;
        }
        // Lower-priority items collapse once acknowledged; urgent ones stay
        // visible until they expire / get deactivated.
        if (a.priority !== "urgent" && ackSet.has(a.id)) return false;
        return true;
      })
      .map((a) => ({ ...a, acknowledged: ackSet.has(a.id) }));
  }),

  create: tenantProcedure
    .input(
      z.object({
        title: z.string().trim().min(1).max(200),
        body: z.string().trim().min(1).max(5000),
        priority: priorityEnum.default("normal"),
        targetBranches: z.array(z.string()).default([]),
        targetRoles: z.array(z.enum(ROLE_VALUES)).default([]),
        expiresAt: z.coerce.date().nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requireOwner(ctx.currentMembership.role);
      const [created] = await ctx.db
        .insert(announcements)
        .values({
          institutionId: ctx.currentInstitution.id,
          title: input.title,
          body: input.body,
          priority: input.priority,
          targetBranches: input.targetBranches,
          targetRoles: input.targetRoles,
          createdByUserId: ctx.user.id,
          expiresAt: input.expiresAt ?? null,
        })
        .returning();
      if (created) {
        await logAction({
          ctx,
          action: "announcement.created",
          entityType: "announcement",
          entityId: created.id,
          entityLabel: created.title,
          details: {
            priority: input.priority,
            targetBranches: input.targetBranches.length,
            targetRoles: input.targetRoles.length,
          },
        });
      }
      return created;
    }),

  update: tenantProcedure
    .input(
      z.object({
        id: z.string().min(1),
        title: z.string().trim().min(1).max(200).optional(),
        body: z.string().trim().min(1).max(5000).optional(),
        priority: priorityEnum.optional(),
        targetBranches: z.array(z.string()).optional(),
        targetRoles: z.array(z.enum(ROLE_VALUES)).optional(),
        expiresAt: z.coerce.date().nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requireOwner(ctx.currentMembership.role);
      const [existing] = await ctx.db
        .select({ id: announcements.id })
        .from(announcements)
        .where(
          and(
            eq(announcements.id, input.id),
            eq(announcements.institutionId, ctx.currentInstitution.id),
          ),
        )
        .limit(1);
      if (!existing) throw new TRPCError({ code: "NOT_FOUND" });

      const [updated] = await ctx.db
        .update(announcements)
        .set({
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.body !== undefined ? { body: input.body } : {}),
          ...(input.priority !== undefined ? { priority: input.priority } : {}),
          ...(input.targetBranches !== undefined
            ? { targetBranches: input.targetBranches }
            : {}),
          ...(input.targetRoles !== undefined
            ? { targetRoles: input.targetRoles }
            : {}),
          ...(input.expiresAt !== undefined
            ? { expiresAt: input.expiresAt }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(announcements.id, existing.id))
        .returning();
      return updated;
    }),

  deactivate: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requireOwner(ctx.currentMembership.role);
      const [updated] = await ctx.db
        .update(announcements)
        .set({ isActive: false, updatedAt: new Date() })
        .where(
          and(
            eq(announcements.id, input.id),
            eq(announcements.institutionId, ctx.currentInstitution.id),
          ),
        )
        .returning();
      if (!updated) throw new TRPCError({ code: "NOT_FOUND" });
      return updated;
    }),

  acknowledge: protectedProcedure
    .input(z.object({ announcementId: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const [a] = await ctx.db
        .select({ id: announcements.id, institutionId: announcements.institutionId })
        .from(announcements)
        .where(eq(announcements.id, input.announcementId))
        .limit(1);
      if (!a) throw new TRPCError({ code: "NOT_FOUND" });

      // Idempotent: insert with on-conflict do-nothing so a re-click
      // after a network blip doesn't error out.
      await ctx.db
        .insert(announcementAcknowledgements)
        .values({ announcementId: a.id, userId: ctx.user.id })
        .onConflictDoNothing();
      return { ok: true };
    }),

  getAcknowledgementStats: tenantProcedure
    .input(z.object({ announcementId: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      requireOwner(ctx.currentMembership.role);
      const [a] = await ctx.db
        .select()
        .from(announcements)
        .where(
          and(
            eq(announcements.id, input.announcementId),
            eq(announcements.institutionId, ctx.currentInstitution.id),
          ),
        )
        .limit(1);
      if (!a) throw new TRPCError({ code: "NOT_FOUND" });

      // Target = active memberships in this institution narrowed by the
      // announcement's target_branches / target_roles. Empty arrays mean
      // "all", so we leave the corresponding clause off.
      const conds = [
        eq(memberships.institutionId, ctx.currentInstitution.id),
        eq(memberships.isActive, true),
      ];
      if (a.targetBranches.length > 0) {
        conds.push(inArray(memberships.branchId, a.targetBranches));
      }
      if (a.targetRoles.length > 0) {
        conds.push(
          inArray(
            memberships.role,
            a.targetRoles as (typeof ROLE_VALUES)[number][],
          ),
        );
      }
      const [{ n: targetN }] = await ctx.db
        .select({ n: sql<string>`count(*)::int` })
        .from(memberships)
        .where(and(...conds));
      const targetCount = Number(targetN ?? 0);

      const [{ n: ackN }] = await ctx.db
        .select({ n: sql<string>`count(*)::int` })
        .from(announcementAcknowledgements)
        .where(eq(announcementAcknowledgements.announcementId, a.id));
      const acknowledgedCount = Number(ackN ?? 0);

      const percentage =
        targetCount > 0
          ? Math.round((acknowledgedCount / targetCount) * 100)
          : 0;

      return { targetCount, acknowledgedCount, percentage };
    }),
});

export type AnnouncementRouter = typeof announcementRouter;
