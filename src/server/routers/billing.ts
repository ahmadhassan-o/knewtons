// Billing router. Read-only at this stage:
//   listPlans              — every active plan with its feature codes (pricing page, admin UI)
//   getCurrentSubscription — the current tenant's subscription + plan + feature set
//   listFeatures           — full feature catalogue (admin UI)
// Procedures are protectedProcedure for now; we'll layer platform-admin-only
// guards on the mutation endpoints once the super-admin UI lands.
import { TRPCError } from "@trpc/server";
import { asc, eq } from "drizzle-orm";
import { router, protectedProcedure, tenantProcedure } from "../trpc";
import { plans, features, planFeatures, subscriptions } from "@/db/schema/billing";

export const billingRouter = router({
  listPlans: protectedProcedure.query(async ({ ctx }) => {
    const planRows = await ctx.db
      .select()
      .from(plans)
      .where(eq(plans.isActive, true))
      .orderBy(asc(plans.displayOrder));

    if (planRows.length === 0) return [];

    const mappingRows = await ctx.db
      .select({
        planId: planFeatures.planId,
        featureCode: features.code,
        featureName: features.name,
        featureCategory: features.category,
      })
      .from(planFeatures)
      .innerJoin(features, eq(planFeatures.featureId, features.id));

    const byPlan = new Map<string, typeof mappingRows>();
    for (const row of mappingRows) {
      const list = byPlan.get(row.planId) ?? [];
      list.push(row);
      byPlan.set(row.planId, list);
    }

    return planRows.map((p) => ({
      ...p,
      features: (byPlan.get(p.id) ?? []).map((m) => ({
        code: m.featureCode,
        name: m.featureName,
        category: m.featureCategory,
      })),
    }));
  }),

  getCurrentSubscription: tenantProcedure.query(async ({ ctx }) => {
    const [sub] = await ctx.db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.institutionId, ctx.currentInstitution.id))
      .limit(1);

    if (!sub) {
      return { subscription: null, plan: null, features: [] as string[] };
    }

    const [plan] = await ctx.db
      .select()
      .from(plans)
      .where(eq(plans.id, sub.planId))
      .limit(1);

    if (!plan) {
      // Subscription points at a plan that no longer exists — restrict FK
      // should prevent this, but surface clearly if the invariant breaks.
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Subscription references a missing plan.",
      });
    }

    const featureRows = await ctx.db
      .select({ code: features.code })
      .from(planFeatures)
      .innerJoin(features, eq(planFeatures.featureId, features.id))
      .where(eq(planFeatures.planId, sub.planId));

    return {
      subscription: sub,
      plan,
      features: featureRows.map((r) => r.code),
    };
  }),

  listFeatures: protectedProcedure.query(async ({ ctx }) => {
    return ctx.db.select().from(features).orderBy(asc(features.category), asc(features.code));
  }),
});
