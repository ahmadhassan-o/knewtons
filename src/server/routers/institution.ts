// Institution router. Three procedures for the spine:
//   list       — institutions the signed-in user has a membership in
//   getCurrent — the institution resolved from the host (tenant-scoped)
//   create     — provision a new institution and own-membership for the caller
import { z } from "zod";
import { eq } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { router, protectedProcedure, tenantProcedure } from "../trpc";
import { institutions } from "@/db/schema/institutions";
import { memberships } from "@/db/schema/memberships";

export const institutionRouter = router({
  list: protectedProcedure.query(async ({ ctx }) => {
    const rows = await ctx.db
      .select({ institution: institutions, membership: memberships })
      .from(memberships)
      .innerJoin(institutions, eq(memberships.institutionId, institutions.id))
      .where(eq(memberships.userId, ctx.user.id));
    return rows;
  }),

  getCurrent: tenantProcedure.query(({ ctx }) => ({
    institution: ctx.currentInstitution,
    membership: ctx.currentMembership,
    branch: ctx.currentBranch,
  })),

  create: protectedProcedure
    .input(
      z.object({
        slug: z
          .string()
          .min(2)
          .max(40)
          .regex(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/, "lowercase letters, digits, hyphens"),
        name: z.string().min(2).max(120),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const existing = await ctx.db
        .select({ id: institutions.id })
        .from(institutions)
        .where(eq(institutions.slug, input.slug))
        .limit(1);
      if (existing.length > 0) {
        throw new TRPCError({ code: "CONFLICT", message: "Slug already taken." });
      }

      const [created] = await ctx.db
        .insert(institutions)
        .values({ slug: input.slug, name: input.name })
        .returning();
      if (!created) {
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      }

      await ctx.db.insert(memberships).values({
        userId: ctx.user.id,
        institutionId: created.id,
        role: "owner",
      });

      return created;
    }),
});
