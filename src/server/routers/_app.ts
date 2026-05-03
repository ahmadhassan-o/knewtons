// Root tRPC router. Add new feature routers here.
import { router } from "../trpc";
import { institutionRouter } from "./institution";
import { branchRouter } from "./branch";
import { teamRouter } from "./team";
import { profileRouter } from "./profile";
import { billingRouter } from "./billing";
import { subscriptionRouter } from "./subscription";
import { onboardingRouter } from "./onboarding";
import { adminRouter } from "./admin";
import { authRouter } from "./auth";

export const appRouter = router({
  auth: authRouter,
  institution: institutionRouter,
  branch: branchRouter,
  team: teamRouter,
  profile: profileRouter,
  billing: billingRouter,
  subscription: subscriptionRouter,
  onboarding: onboardingRouter,
  admin: adminRouter,
});

export type AppRouter = typeof appRouter;
