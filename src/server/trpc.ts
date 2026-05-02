// tRPC initialisation + the four procedure tiers used across the app:
//   publicProcedure       — anyone, no auth
//   protectedProcedure    — signed-in user
//   tenantProcedure       — signed-in user *with* a resolved institution +
//                            active membership *and* a usable subscription
//                            (platform admins bypass the subscription check)
//   platformAdminProcedure — signed-in user with users.is_platform_admin = true
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { ZodError } from "zod";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { users } from "@/db/schema/auth";
import { getSubscriptionState, isUsable } from "@/lib/subscription";
import { FeatureRequiredError } from "@/lib/feature-gate";
import type { Context } from "./context";

const t = initTRPC.context<Context>().create({
  transformer: superjson,
  errorFormatter({ shape, error }) {
    const cause = error.cause;
    // Feature-gate errors get a structured payload so the client can
    // pattern-match on `data.kind === "feature-required"` instead of
    // parsing the message string.
    if (cause instanceof FeatureRequiredError) {
      return {
        ...shape,
        data: {
          ...shape.data,
          kind: "feature-required" as const,
          featureCode: cause.featureCode,
          requiredPlan: cause.requiredPlan ?? null,
        },
      };
    }
    return {
      ...shape,
      data: {
        ...shape.data,
        zodError: cause instanceof ZodError ? z.treeifyError(cause) : null,
      },
    };
  },
});

export const router = t.router;
export const publicProcedure = t.procedure;

export const protectedProcedure = t.procedure.use(({ ctx, next }) => {
  if (!ctx.session || !ctx.user) {
    throw new TRPCError({ code: "UNAUTHORIZED" });
  }
  return next({ ctx: { ...ctx, session: ctx.session, user: ctx.user } });
});

export const platformAdminProcedure = protectedProcedure.use(async ({ ctx, next }) => {
  // Better-Auth's session user doesn't include our custom is_platform_admin
  // column unless we register it as an additionalField. Read it directly —
  // admin endpoints are low-traffic, so the extra SELECT is fine.
  const [row] = await ctx.db
    .select({ isPlatformAdmin: users.isPlatformAdmin })
    .from(users)
    .where(eq(users.id, ctx.user.id))
    .limit(1);
  if (!row?.isPlatformAdmin) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Platform admin only." });
  }
  return next({ ctx });
});

export const tenantProcedure = protectedProcedure.use(async ({ ctx, next }) => {
  if (!ctx.currentInstitution) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "No tenant resolved for this request.",
    });
  }
  if (!ctx.currentMembership) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "User has no active membership in this institution.",
    });
  }

  // Defense in depth: the (app) layout already redirects on a non-usable
  // subscription, but tRPC procedures must enforce too — direct API calls
  // (e.g. from a stale tab) bypass the layout. Platform admins skip this
  // check so they can keep operating on a tenant in any state.
  const [row] = await ctx.db
    .select({ isPlatformAdmin: users.isPlatformAdmin })
    .from(users)
    .where(eq(users.id, ctx.user.id))
    .limit(1);
  const isPlatformAdmin = !!row?.isPlatformAdmin;

  const subscriptionState = await getSubscriptionState(
    ctx.db,
    ctx.currentInstitution.id,
  );

  if (!isPlatformAdmin && !isUsable(subscriptionState)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Subscription not active",
    });
  }

  return next({
    ctx: {
      ...ctx,
      currentInstitution: ctx.currentInstitution,
      currentMembership: ctx.currentMembership,
      subscriptionState,
    },
  });
});
