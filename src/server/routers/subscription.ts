// Subscription router. Endpoints that drive the in-app subscription/feature
// gating UI (the live billing-management endpoints — listPlans, listFeatures,
// getCurrentSubscription — stay in src/server/routers/billing.ts).
//
//   checkFeatures — feature codes the current tenant has access to. Powers
//                   the useFeature() hook + <FeatureGate> component. Cached
//                   aggressively on the client (5 min stale-time).
import { router, tenantProcedure } from "../trpc";
import { getInstitutionFeatures } from "@/lib/subscription";

export const subscriptionRouter = router({
  checkFeatures: tenantProcedure.query(async ({ ctx }) => {
    const set = await getInstitutionFeatures(ctx.db, ctx.currentInstitution.id);
    return Array.from(set);
  }),
});
