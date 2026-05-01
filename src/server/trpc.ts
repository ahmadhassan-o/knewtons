// tRPC initialisation + the four procedure tiers used across the app:
//   publicProcedure       — anyone, no auth
//   protectedProcedure    — signed-in user
//   tenantProcedure       — signed-in user *with* a resolved institution + active membership
//   platformAdminProcedure — signed-in user with users.is_platform_admin = true
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { ZodError } from "zod";
import type { Context } from "./context";

const t = initTRPC.context<Context>().create({
  transformer: superjson,
  errorFormatter({ shape, error }) {
    return {
      ...shape,
      data: {
        ...shape.data,
        zodError:
          error.cause instanceof ZodError ? z.treeifyError(error.cause) : null,
      },
    };
  },
});

// Lazy import to avoid pulling zod into the trpc.ts top-level if errorFormatter
// isn't reached. (Workaround: zod has to be in scope inside errorFormatter.)
import { z } from "zod";
import { eq } from "drizzle-orm";
import { users } from "@/db/schema/auth";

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

export const tenantProcedure = protectedProcedure.use(({ ctx, next }) => {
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
  return next({
    ctx: {
      ...ctx,
      currentInstitution: ctx.currentInstitution,
      currentMembership: ctx.currentMembership,
    },
  });
});
