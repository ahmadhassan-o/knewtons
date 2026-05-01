// Plan editor. Lists every feature with a checkbox; saving replaces the plan's
// feature set wholesale via admin.updatePlanFeatures.
import { notFound } from "next/navigation";
import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { plans, features, planFeatures } from "@/db/schema/billing";
import { PlanEditor } from "@/components/admin/plan-editor";

export default async function PlanEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [plan] = await db.select().from(plans).where(eq(plans.id, id)).limit(1);
  if (!plan) notFound();

  const allFeatures = await db
    .select()
    .from(features)
    .orderBy(asc(features.category), asc(features.code));
  const mappings = await db
    .select({ featureId: planFeatures.featureId })
    .from(planFeatures)
    .where(eq(planFeatures.planId, plan.id));

  const initialCodes = mappings
    .map((m) => allFeatures.find((f) => f.id === m.featureId)?.code)
    .filter((c): c is string => Boolean(c));

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/plans" className="text-xs text-muted-foreground hover:text-primary-600">
          ← All plans
        </Link>
        <h1 className="mt-1 text-xl font-bold tracking-tight text-foreground md:text-2xl">{plan.name}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          <span className="font-mono">{plan.code}</span> · {plan.description ?? "No description."}
        </p>
      </div>
      <PlanEditor
        planId={plan.id}
        features={allFeatures.map((f) => ({
          code: f.code,
          name: f.name,
          category: f.category ?? "uncategorised",
        }))}
        initialCodes={initialCodes}
      />
    </div>
  );
}
