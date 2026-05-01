// Root tRPC router. Add new feature routers here.
import { router } from "../trpc";
import { institutionRouter } from "./institution";
import { billingRouter } from "./billing";
import { adminRouter } from "./admin";

export const appRouter = router({
  institution: institutionRouter,
  billing: billingRouter,
  admin: adminRouter,
});

export type AppRouter = typeof appRouter;
