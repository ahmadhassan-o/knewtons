// Idempotent seed for the billing tables. Re-runnable: every plan, feature, and
// plan↔feature mapping is upserted by its natural key. Run via `pnpm db:seed`.
// `loadEnv` MUST be the first import — its side effects populate process.env
// before @/env's validator runs (transitively pulled in by ./index).
import "./loadEnv";
import { and, eq } from "drizzle-orm";
import { db, pool } from "./index";
import { plans, features, planFeatures } from "./schema/billing";

type PlanSeed = {
  code: string;
  name: string;
  description: string;
  trialDays: number;
  isDefaultTrial: boolean;
  displayOrder: number;
};

const PLAN_SEEDS: PlanSeed[] = [
  {
    code: "trial",
    name: "Trial",
    description: "14-day evaluation with all core features.",
    trialDays: 14,
    isDefaultTrial: true,
    displayOrder: 0,
  },
  {
    code: "starter",
    name: "Starter",
    description: "For small institutions getting started.",
    trialDays: 0,
    isDefaultTrial: false,
    displayOrder: 1,
  },
  {
    code: "pro",
    name: "Pro",
    description: "Multi-branch institutions with comms and payments.",
    trialDays: 0,
    isDefaultTrial: false,
    displayOrder: 2,
  },
  {
    code: "enterprise",
    name: "Enterprise",
    description: "Everything, including HR/payroll, AI, and API access.",
    trialDays: 0,
    isDefaultTrial: false,
    displayOrder: 3,
  },
];

type FeatureSeed = {
  code: string;
  name: string;
  description: string;
  category: "core" | "comms" | "payments" | "advanced";
};

const FEATURE_SEEDS: FeatureSeed[] = [
  { code: "unlimited_students", name: "Unlimited Students", description: "No student count limit", category: "core" },
  { code: "multi_branch", name: "Multi-Branch", description: "Multiple branches/campuses", category: "core" },
  { code: "custom_domain", name: "Custom Domain", description: "Use your own domain", category: "core" },
  { code: "whatsapp_messaging", name: "WhatsApp Messaging", description: "WhatsApp Business integration", category: "comms" },
  { code: "online_payments", name: "Online Payments", description: "KuickPay, JazzCash, EasyPaisa", category: "payments" },
  { code: "hr_payroll", name: "HR & Payroll", description: "HR & payroll module", category: "advanced" },
  { code: "ai_features", name: "AI Features", description: "AI-powered features", category: "advanced" },
  { code: "advanced_reports", name: "Advanced Reports", description: "Advanced analytics & reports", category: "advanced" },
  { code: "api_access", name: "API Access", description: "API access for integrations", category: "advanced" },
];

const PLAN_FEATURE_MAP: Record<string, string[]> = {
  trial: ["unlimited_students"],
  starter: ["unlimited_students"],
  pro: [
    "unlimited_students",
    "multi_branch",
    "custom_domain",
    "whatsapp_messaging",
    "online_payments",
    "advanced_reports",
  ],
  enterprise: FEATURE_SEEDS.map((f) => f.code),
};

async function main() {
  for (const p of PLAN_SEEDS) {
    await db
      .insert(plans)
      .values({
        code: p.code,
        name: p.name,
        description: p.description,
        trialDays: p.trialDays,
        isDefaultTrial: p.isDefaultTrial,
        displayOrder: p.displayOrder,
      })
      .onConflictDoUpdate({
        target: plans.code,
        set: {
          name: p.name,
          description: p.description,
          trialDays: p.trialDays,
          isDefaultTrial: p.isDefaultTrial,
          displayOrder: p.displayOrder,
          updatedAt: new Date(),
        },
      });
  }

  for (const f of FEATURE_SEEDS) {
    await db
      .insert(features)
      .values({
        code: f.code,
        name: f.name,
        description: f.description,
        category: f.category,
      })
      .onConflictDoUpdate({
        target: features.code,
        set: {
          name: f.name,
          description: f.description,
          category: f.category,
          updatedAt: new Date(),
        },
      });
  }

  // Resolve plan/feature ids once.
  const planRows = await db.select({ id: plans.id, code: plans.code }).from(plans);
  const featureRows = await db.select({ id: features.id, code: features.code }).from(features);
  const planId = (code: string) => planRows.find((r) => r.code === code)?.id;
  const featureId = (code: string) => featureRows.find((r) => r.code === code)?.id;

  let mappingCount = 0;
  for (const [planCode, featureCodes] of Object.entries(PLAN_FEATURE_MAP)) {
    const pid = planId(planCode);
    if (!pid) throw new Error(`Plan ${planCode} not found after upsert`);
    for (const fcode of featureCodes) {
      const fid = featureId(fcode);
      if (!fid) throw new Error(`Feature ${fcode} not found after upsert`);
      const existing = await db
        .select({ planId: planFeatures.planId })
        .from(planFeatures)
        .where(and(eq(planFeatures.planId, pid), eq(planFeatures.featureId, fid)))
        .limit(1);
      if (existing.length === 0) {
        await db.insert(planFeatures).values({ planId: pid, featureId: fid });
      }
      mappingCount++;
    }
  }

  const allPlans = await db.select({ id: plans.id }).from(plans);
  const allFeatures = await db.select({ id: features.id }).from(features);
  const allMappings = await db.select({ planId: planFeatures.planId }).from(planFeatures);

  console.log(`Seed complete:`);
  console.log(`  plans:    ${allPlans.length}`);
  console.log(`  features: ${allFeatures.length}`);
  console.log(`  mappings: ${allMappings.length} (intended ${mappingCount})`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
