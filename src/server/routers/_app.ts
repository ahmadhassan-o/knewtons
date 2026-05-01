// Root tRPC router. Add new feature routers here.
import { router } from "../trpc";
import { institutionRouter } from "./institution";

export const appRouter = router({
  institution: institutionRouter,
});

export type AppRouter = typeof appRouter;
