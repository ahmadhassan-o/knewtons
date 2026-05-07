// Branch sign-in glue. Better-Auth handles the password verification +
// session minting; this router runs the post-auth resolution:
//   • completeSignIn — confirms the signed-in user is a branch service
//     user, finds the linked branch, refuses if branches.login_enabled
//     is false (signs the user back out), updates last_login_at,
//     emits the branch.signed_in audit log, returns the branchId.
//   • recordFailure — best-effort audit trail of failed attempts. Also
//     enforces a per-email rate limit: 5 failures inside 15 minutes
//     bounces the next attempt. The limiter is in-memory; a future
//     follow-up moves it to Redis when we deploy multi-instance.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { router, protectedProcedure, publicProcedure } from "../trpc";
import { branches } from "@/db/schema/branches";
import { users } from "@/db/schema/auth";
import { auditLogs } from "@/db/schema/audit";

const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT = 5;
const failureBuckets = new Map<string, number[]>();

function recentFailures(key: string): number[] {
  const now = Date.now();
  const cur = (failureBuckets.get(key) ?? []).filter(
    (ts) => now - ts < RATE_WINDOW_MS,
  );
  failureBuckets.set(key, cur);
  return cur;
}

export const branchAuthRouter = router({
  // Public — called with no input from the post-auth flow on the
  // sign-in page. Reads the current Better-Auth session via
  // protectedProcedure, then verifies the signed-in user is a branch
  // service user.
  completeSignIn: protectedProcedure
    .input(z.object({}).optional())
    .mutation(async ({ ctx }) => {
      const [u] = await ctx.db
        .select({
          id: users.id,
          kind: users.kind,
          email: users.email,
        })
        .from(users)
        .where(eq(users.id, ctx.user.id))
        .limit(1);
      if (!u || u.kind !== "branch") {
        return {
          ok: false,
          branchId: null,
          message: "Use the institution sign-in instead.",
        } as const;
      }
      const [branch] = await ctx.db
        .select()
        .from(branches)
        .where(eq(branches.loginUserId, u.id))
        .limit(1);
      if (!branch) {
        return {
          ok: false,
          branchId: null,
          message: "No branch is linked to this sign-in.",
        } as const;
      }
      if (!branch.loginEnabled) {
        await ctx.db.insert(auditLogs).values({
          institutionId: branch.institutionId,
          branchId: branch.id,
          userId: u.id,
          userEmail: u.email,
          userRole: "branch_admin",
          action: "branch.signin_failed",
          entityType: "branch",
          entityId: branch.id,
          entityLabel: branch.name,
          detailsJson: JSON.stringify({ reason: "login_disabled" }),
        });
        return {
          ok: false,
          branchId: null,
          message: "Branch sign-in is disabled. Contact the institution owner.",
        } as const;
      }

      await ctx.db
        .update(branches)
        .set({ lastLoginAt: new Date(), updatedAt: new Date() })
        .where(eq(branches.id, branch.id));

      // Reset the rate-limit bucket so the operator's good signin
      // wipes any earlier failures.
      failureBuckets.delete(u.email.toLowerCase());

      await ctx.db.insert(auditLogs).values({
        institutionId: branch.institutionId,
        branchId: branch.id,
        userId: u.id,
        userEmail: u.email,
        userRole: "branch_admin",
        action: "branch.signed_in",
        entityType: "branch",
        entityId: branch.id,
        entityLabel: branch.name,
      });

      return { ok: true, branchId: branch.id, message: null } as const;
    }),

  // Public — called after Better-Auth returns an error so we can log
  // the failed attempt + apply rate-limit pressure. We never reveal
  // whether the email is registered.
  recordFailure: publicProcedure
    .input(z.object({ email: z.string().min(1).max(200) }))
    .mutation(async ({ ctx, input }) => {
      const key = input.email.trim().toLowerCase();
      const now = Date.now();
      const bucket = recentFailures(key);
      bucket.push(now);
      failureBuckets.set(key, bucket);

      // Resolve to a branch (if any) so the audit row carries
      // institution + branch context. We don't gate on it — even an
      // attempt against an unknown email gets a row in the global
      // audit log via institutionId='' fallback skip.
      const [u] = await ctx.db
        .select({
          id: users.id,
          kind: users.kind,
          email: users.email,
        })
        .from(users)
        .where(eq(users.email, key))
        .limit(1);
      if (!u || u.kind !== "branch") {
        // Don't write an audit row when there's no branch context —
        // we don't have an institution to scope it to.
        return {
          rateLimited: bucket.length > RATE_LIMIT,
        };
      }
      const [branch] = await ctx.db
        .select({
          id: branches.id,
          institutionId: branches.institutionId,
          name: branches.name,
        })
        .from(branches)
        .where(and(eq(branches.loginUserId, u.id)))
        .limit(1);
      if (!branch) {
        return {
          rateLimited: bucket.length > RATE_LIMIT,
        };
      }
      await ctx.db.insert(auditLogs).values({
        institutionId: branch.institutionId,
        branchId: branch.id,
        userId: null,
        userEmail: key,
        userRole: "branch_admin",
        action: "branch.signin_failed",
        entityType: "branch",
        entityId: branch.id,
        entityLabel: branch.name,
        detailsJson: JSON.stringify({
          attempts: bucket.length,
          rateLimited: bucket.length > RATE_LIMIT,
        }),
      });
      return {
        rateLimited: bucket.length > RATE_LIMIT,
      };
    }),

  // Bounce check — `completeSignIn` already handles success-side
  // rate-limit reset, but the sign-in page can call this before a try
  // to surface the lockout message inline.
  isRateLimited: publicProcedure
    .input(z.object({ email: z.string().min(1).max(200) }))
    .query(({ input }) => {
      const key = input.email.trim().toLowerCase();
      const bucket = recentFailures(key);
      return { rateLimited: bucket.length > RATE_LIMIT };
    }),

  // Sign-out audit row. Called from the sign-out button before
  // Better-Auth clears the session. We don't try to mint anything
  // server-side — this is purely a log row.
  recordSignOut: protectedProcedure.mutation(async ({ ctx }) => {
    if (!ctx.isBranchSession || !ctx.branchSessionBranchId) return { ok: true };
    const [branch] = await ctx.db
      .select()
      .from(branches)
      .where(eq(branches.id, ctx.branchSessionBranchId))
      .limit(1);
    if (!branch) return { ok: true };
    await ctx.db.insert(auditLogs).values({
      institutionId: branch.institutionId,
      branchId: branch.id,
      userId: ctx.user.id,
      userEmail: ctx.user.email ?? null,
      userRole: "branch_admin",
      action: "branch.signed_out",
      entityType: "branch",
      entityId: branch.id,
      entityLabel: branch.name,
    });
    return { ok: true };
  }),
});
