// Root tRPC router. Add new feature routers here.
import { router } from "../trpc";
import { institutionRouter } from "./institution";
import { billingRouter } from "./billing";

export const appRouter = router({
  institution: institutionRouter,
  billing: billingRouter,
});

export type AppRouter = typeof appRouter;
