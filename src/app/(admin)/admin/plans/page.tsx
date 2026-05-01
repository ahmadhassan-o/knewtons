// Plans list. Server-fetches every plan + its features (codes), then hands
// off to <PlanCardsGrid /> for the staggered card grid + gold accent on the
// "most popular" plan.
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { plans, planFeatures, features } from "@/db/schema/billing";
import { PlanCardsGrid } from "@/components/admin/plan-cards-grid";

export default async function PlansListPage() {
  const allPlans = await db.select().from(plans).orderBy(asc(plans.displayOrder));
  const allFeatures = await db
    .select()
    .from(features)
    .orderBy(asc(features.category), asc(features.code));
  const mappings = await db.select().from(planFeatures);

  const plansWithFeatures = allPlans.map((p) => ({
    id: p.id,
    code: p.code,
    name: p.name,
    description: p.description ?? "",
    isActive: p.isActive,
    isDefaultTrial: p.isDefaultTrial,
    trialDays: p.trialDays,
    displayOrder: p.displayOrder,
    featureNames: mappings
      .filter((m) => m.planId === p.id)
      .map((m) => allFeatures.find((f) => f.id === m.featureId)?.name)
      .filter((n): n is string => Boolean(n)),
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-foreground md:text-2xl">Plans</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          The plans tenants subscribe to. Click a plan to edit its feature set.
        </p>
      </div>
      <PlanCardsGrid plans={plansWithFeatures} />
    </div>
  );
}

// `eq` is referenced via mappings; keep the import noiseless.
void eq;
