// tRPC initialisation + the three procedure tiers used across the app:
//   publicProcedure    — anyone, no auth
//   protectedProcedure — signed-in user
//   tenantProcedure    — signed-in user *with* a resolved institution + active membership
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

export const router = t.router;
export const publicProcedure = t.procedure;

export const protectedProcedure = t.procedure.use(({ ctx, next }) => {
  if (!ctx.session || !ctx.user) {
    throw new TRPCError({ code: "UNAUTHORIZED" });
  }
  return next({ ctx: { ...ctx, session: ctx.session, user: ctx.user } });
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
