// Feedback router. Two surfaces:
//   - submit  — protectedProcedure. Any signed-in user. Records type,
//               title, description, optional screenshots / video / page
//               metadata. We auto-resolve the submitter's institution
//               from their first active membership (best-effort
//               denormalisation; null is fine if they're between
//               institutions).
//   - admin   — platformAdminProcedure. List with filters, detail,
//               status / notes mutations, dashboard stats, sidebar
//               badge count. The "new" status drives the sidebar pill.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  or,
} from "drizzle-orm";
import { router, protectedProcedure, platformAdminProcedure } from "../trpc";
import { feedback } from "@/db/schema/feedback";
import { users } from "@/db/schema/auth";
import { institutions } from "@/db/schema/institutions";
import { memberships } from "@/db/schema/memberships";

const typeEnum = z.enum(["bug", "feature", "feedback"]);
const severityEnum = z.enum(["low", "medium", "high", "critical"]);
const statusEnum = z.enum(["new", "in_progress", "resolved", "wont_fix"]);

// Loom + YouTube only. Spec says "validates URL, accepts loom.com /
// youtube.com / youtu.be" — we keep the protocol open for either
// scheme so a paste from the address bar works.
const VIDEO_RE =
  /^https?:\/\/(?:[a-z0-9-]+\.)*(loom\.com|youtube\.com|youtu\.be)(?:\/|$)/i;

export const feedbackRouter = router({
  submit: protectedProcedure
    .input(
      z
        .object({
          type: typeEnum,
          title: z.string().trim().min(3).max(120),
          description: z.string().trim().min(10).max(5000),
          severity: severityEnum.optional(),
          screenshotUrls: z
            .array(z.string().min(1).max(500))
            .max(5)
            .optional(),
          videoUrl: z
            .string()
            .trim()
            .max(500)
            .regex(VIDEO_RE, "Use a Loom or YouTube link")
            .optional(),
          pageUrl: z.string().trim().max(2000).optional(),
          userAgent: z.string().trim().max(500).optional(),
        })
        .superRefine((val, ctx) => {
          if (val.type === "bug" && !val.severity) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: "Severity is required for bug reports.",
              path: ["severity"],
            });
          }
        }),
    )
    .mutation(async ({ ctx, input }) => {
      // Best-effort tenant attribution. Pick the user's first active
      // membership so the admin list can show "from <tenant>". If
      // they're not in any tenant (rare today) the column stays null.
      const [primary] = await ctx.db
        .select({ institutionId: memberships.institutionId })
        .from(memberships)
        .where(
          and(
            eq(memberships.userId, ctx.user.id),
            eq(memberships.isActive, true),
          ),
        )
        .orderBy(asc(memberships.createdAt))
        .limit(1);

      const [created] = await ctx.db
        .insert(feedback)
        .values({
          userId: ctx.user.id,
          institutionId: primary?.institutionId ?? null,
          type: input.type,
          title: input.title,
          description: input.description,
          severity: input.severity ?? null,
          screenshotUrls: input.screenshotUrls ?? [],
          videoUrl: input.videoUrl ?? null,
          pageUrl: input.pageUrl ?? null,
          userAgent: input.userAgent ?? null,
        })
        .returning({ id: feedback.id });
      if (!created) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      return { id: created.id };
    }),

  listForAdmin: platformAdminProcedure
    .input(
      z
        .object({
          type: typeEnum.optional(),
          status: statusEnum.optional(),
          severity: severityEnum.optional(),
          search: z.string().trim().min(1).max(120).optional(),
          limit: z.number().int().positive().max(100).default(25),
          offset: z.number().int().min(0).default(0),
        })
        .default({ limit: 25, offset: 0 }),
    )
    .query(async ({ ctx, input }) => {
      const conditions = [];
      if (input.type) conditions.push(eq(feedback.type, input.type));
      if (input.status) conditions.push(eq(feedback.status, input.status));
      if (input.severity) conditions.push(eq(feedback.severity, input.severity));
      if (input.search) {
        const term = `%${input.search}%`;
        const cond = or(
          ilike(feedback.title, term),
          ilike(feedback.description, term),
        );
        if (cond) conditions.push(cond);
      }
      const where = conditions.length ? and(...conditions) : undefined;

      const [{ total }] = await ctx.db
        .select({ total: count() })
        .from(feedback)
        .where(where);

      const rows = await ctx.db
        .select({
          feedback,
          submitter: {
            id: users.id,
            name: users.name,
            email: users.email,
            image: users.image,
          },
          institution: {
            id: institutions.id,
            name: institutions.name,
            slug: institutions.slug,
          },
        })
        .from(feedback)
        .leftJoin(users, eq(users.id, feedback.userId))
        .leftJoin(institutions, eq(institutions.id, feedback.institutionId))
        .where(where)
        .orderBy(desc(feedback.createdAt))
        .limit(input.limit)
        .offset(input.offset);

      return {
        rows,
        total: Number(total),
        limit: input.limit,
        offset: input.offset,
      };
    }),

  getById: platformAdminProcedure
    .input(z.object({ id: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      const [row] = await ctx.db
        .select({
          feedback,
          submitter: {
            id: users.id,
            name: users.name,
            email: users.email,
            image: users.image,
          },
          institution: {
            id: institutions.id,
            name: institutions.name,
            slug: institutions.slug,
          },
        })
        .from(feedback)
        .leftJoin(users, eq(users.id, feedback.userId))
        .leftJoin(institutions, eq(institutions.id, feedback.institutionId))
        .where(eq(feedback.id, input.id))
        .limit(1);
      if (!row) throw new TRPCError({ code: "NOT_FOUND" });

      // Resolver lookup is a tiny separate query so we don't have to
      // self-join users twice in the main select.
      let resolver: { id: string; name: string; email: string } | null = null;
      if (row.feedback.resolvedByUserId) {
        const [r] = await ctx.db
          .select({ id: users.id, name: users.name, email: users.email })
          .from(users)
          .where(eq(users.id, row.feedback.resolvedByUserId))
          .limit(1);
        resolver = r ?? null;
      }
      return { ...row, resolver };
    }),

  updateStatus: platformAdminProcedure
    .input(
      z.object({
        id: z.string().min(1),
        status: statusEnum,
        adminNotes: z.string().trim().max(5000).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [existing] = await ctx.db
        .select({ id: feedback.id, status: feedback.status })
        .from(feedback)
        .where(eq(feedback.id, input.id))
        .limit(1);
      if (!existing) throw new TRPCError({ code: "NOT_FOUND" });

      // resolved_at + resolved_by stamp on terminal statuses; clear them
      // when moving back to new / in_progress so re-opens don't claim a
      // stale resolver.
      const isTerminal = input.status === "resolved" || input.status === "wont_fix";

      const [updated] = await ctx.db
        .update(feedback)
        .set({
          status: input.status,
          ...(input.adminNotes !== undefined
            ? { adminNotes: input.adminNotes }
            : {}),
          resolvedAt: isTerminal ? new Date() : null,
          resolvedByUserId: isTerminal ? ctx.user.id : null,
          updatedAt: new Date(),
        })
        .where(eq(feedback.id, input.id))
        .returning();
      return updated;
    }),

  updateNotes: platformAdminProcedure
    .input(
      z.object({
        id: z.string().min(1),
        adminNotes: z.string().trim().max(5000),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [updated] = await ctx.db
        .update(feedback)
        .set({ adminNotes: input.adminNotes, updatedAt: new Date() })
        .where(eq(feedback.id, input.id))
        .returning();
      if (!updated) throw new TRPCError({ code: "NOT_FOUND" });
      return updated;
    }),

  getStats: platformAdminProcedure.query(async ({ ctx }) => {
    // Three queries; cheap. We aggregate by type + status server-side
    // and let the admin page split the totals into the four cards.
    const [{ total }] = await ctx.db
      .select({ total: count() })
      .from(feedback);

    const byType = await ctx.db
      .select({
        type: feedback.type,
        n: count(),
      })
      .from(feedback)
      .groupBy(feedback.type);

    const byStatus = await ctx.db
      .select({
        status: feedback.status,
        n: count(),
      })
      .from(feedback)
      .groupBy(feedback.status);

    // Resolved-this-month — one extra cheap query, surfaces the
    // "Resolved this month" card without forcing the page to compute
    // it from the byStatus aggregate (which is all-time).
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);

    const [{ resolvedThisMonth }] = await ctx.db
      .select({ resolvedThisMonth: count() })
      .from(feedback)
      .where(
        and(
          inArray(feedback.status, ["resolved", "wont_fix"] as const),
          gte(feedback.resolvedAt, monthStart),
        ),
      );

    // Open = not in a terminal state. Used for the bugs/features open
    // cards.
    const openByType = await ctx.db
      .select({ type: feedback.type, n: count() })
      .from(feedback)
      .where(inArray(feedback.status, ["new", "in_progress"] as const))
      .groupBy(feedback.type);

    return {
      total: Number(total),
      byType: Object.fromEntries(byType.map((r) => [r.type, Number(r.n)])) as Record<
        "bug" | "feature" | "feedback",
        number
      >,
      byStatus: Object.fromEntries(
        byStatus.map((r) => [r.status, Number(r.n)]),
      ) as Record<"new" | "in_progress" | "resolved" | "wont_fix", number>,
      openByType: Object.fromEntries(
        openByType.map((r) => [r.type, Number(r.n)]),
      ) as Partial<Record<"bug" | "feature" | "feedback", number>>,
      resolvedThisMonth: Number(resolvedThisMonth),
    };
  }),

  getNewCount: platformAdminProcedure.query(async ({ ctx }) => {
    const [{ n }] = await ctx.db
      .select({ n: count() })
      .from(feedback)
      .where(eq(feedback.status, "new"));
    return Number(n);
  }),
});
