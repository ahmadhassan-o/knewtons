// Auth-side helpers that the sign-in flow + future role-aware redirects
// need from the client. Sits at protectedProcedure — the user might not
// yet have a tenant resolved (mid-onboarding), so we deliberately do NOT
// use tenantProcedure here.
import { eq } from "drizzle-orm";
import { router, protectedProcedure } from "../trpc";
import { users } from "@/db/schema/auth";
import { getDefaultLandingPath } from "@/lib/default-landing";

export const authRouter = router({
  // Returns the path the current user should be sent to after sign-in.
  // Wraps the shared default-landing helper so the client doesn't need to
  // duplicate the role/branch resolution rules.
  getDefaultLanding: protectedProcedure.query(async ({ ctx }) => {
    const [row] = await ctx.db
      .select({ isPlatformAdmin: users.isPlatformAdmin })
      .from(users)
      .where(eq(users.id, ctx.user.id))
      .limit(1);
    const isPlatformAdmin = !!row?.isPlatformAdmin;
    const path = await getDefaultLandingPath(ctx.db, ctx.user.id, isPlatformAdmin);
    return { path };
  }),
});
