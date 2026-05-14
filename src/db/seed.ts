// Idempotent seed for the billing + academic catalogue tables. Re-runnable:
// every plan, feature, plan↔feature mapping, system grading scale, and
// grade band is upserted by its natural key. Run via `pnpm db:seed`.
// `loadEnv` MUST be the first import — its side effects populate process.env
// before @/env's validator runs (transitively pulled in by ./index).
import "./loadEnv";
import { and, eq, isNull } from "drizzle-orm";
import { db, pool } from "./index";
import { plans, features, planFeatures } from "./schema/billing";
import { gradingScales, gradeBands } from "./schema/academics";

type PlanSeed = {
  code: string;
  name: string;
  description: string;
  trialDays: number;
  isDefaultTrial: boolean;
  displayOrder: number;
  studentLimit: number | null;
};

const PLAN_SEEDS: PlanSeed[] = [
  {
    code: "trial",
    name: "Trial",
    description: "14-day evaluation with all core features.",
    trialDays: 14,
    isDefaultTrial: true,
    displayOrder: 0,
    studentLimit: 200,
  },
  {
    code: "starter",
    name: "Starter",
    description: "For small institutions getting started.",
    trialDays: 0,
    isDefaultTrial: false,
    displayOrder: 1,
    studentLimit: 200,
  },
  {
    code: "pro",
    name: "Pro",
    description: "Multi-branch institutions with comms and payments.",
    trialDays: 0,
    isDefaultTrial: false,
    displayOrder: 2,
    studentLimit: 1000,
  },
  {
    code: "enterprise",
    name: "Enterprise",
    description: "Everything, including HR/payroll, AI, and API access.",
    trialDays: 0,
    isDefaultTrial: false,
    displayOrder: 3,
    studentLimit: null,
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

type GradingScaleSeed = {
  code: string;
  name: string;
  scaleType: "letter" | "gpa" | "descriptive";
  bands: { grade: string; gp?: string; minPct: string; maxPct: string; isPass?: boolean }[];
};

// Pakistan-relevant grading scales. The boundaries here are the *defaults* —
// admins can customise per-institution from /admin/grading-scales (UI lands
// in a later prompt). Cambridge boundaries vary by session; the values below
// are starting defaults.
const GRADING_SCALE_SEEDS: GradingScaleSeed[] = [
  {
    code: "ibcc_10pt",
    name: "IBCC 10-point (A++ to U)",
    scaleType: "letter",
    bands: [
      { grade: "A++", gp: "4.00", minPct: "95.00", maxPct: "100.00" },
      { grade: "A+",  gp: "3.70", minPct: "90.00", maxPct: "94.99" },
      { grade: "A",   gp: "3.40", minPct: "85.00", maxPct: "89.99" },
      { grade: "B++", gp: "3.10", minPct: "80.00", maxPct: "84.99" },
      { grade: "B+",  gp: "2.80", minPct: "75.00", maxPct: "79.99" },
      { grade: "B",   gp: "2.50", minPct: "70.00", maxPct: "74.99" },
      { grade: "C",   gp: "2.00", minPct: "60.00", maxPct: "69.99" },
      { grade: "D",   gp: "1.50", minPct: "50.00", maxPct: "59.99" },
      { grade: "E",   gp: "1.00", minPct: "40.00", maxPct: "49.99" },
      { grade: "U",                minPct: "0.00",  maxPct: "39.99", isPass: false },
    ],
  },
  {
    code: "old_7pt",
    name: "Old 7-point (A1 to F)",
    scaleType: "letter",
    bands: [
      { grade: "A1", minPct: "80.00", maxPct: "100.00" },
      { grade: "A",  minPct: "70.00", maxPct: "79.99" },
      { grade: "B",  minPct: "60.00", maxPct: "69.99" },
      { grade: "C",  minPct: "50.00", maxPct: "59.99" },
      { grade: "D",  minPct: "40.00", maxPct: "49.99" },
      { grade: "E",  minPct: "33.00", maxPct: "39.99" },
      { grade: "F",  minPct: "0.00",  maxPct: "32.99", isPass: false },
    ],
  },
  {
    code: "hec_4_gpa",
    name: "HEC 4.0 GPA",
    scaleType: "gpa",
    bands: [
      { grade: "A",  gp: "4.00", minPct: "85.00", maxPct: "100.00" },
      { grade: "A-", gp: "3.67", minPct: "80.00", maxPct: "84.99" },
      { grade: "B+", gp: "3.33", minPct: "75.00", maxPct: "79.99" },
      { grade: "B",  gp: "3.00", minPct: "70.00", maxPct: "74.99" },
      { grade: "B-", gp: "2.67", minPct: "65.00", maxPct: "69.99" },
      { grade: "C+", gp: "2.33", minPct: "60.00", maxPct: "64.99" },
      { grade: "C",  gp: "2.00", minPct: "55.00", maxPct: "59.99" },
      { grade: "C-", gp: "1.67", minPct: "50.00", maxPct: "54.99" },
      { grade: "D",  gp: "1.00", minPct: "45.00", maxPct: "49.99" },
      { grade: "F",                minPct: "0.00",  maxPct: "44.99", isPass: false },
    ],
  },
  {
    code: "cambridge",
    name: "Cambridge O/A Level",
    scaleType: "letter",
    bands: [
      { grade: "A*", minPct: "90.00", maxPct: "100.00" },
      { grade: "A",  minPct: "80.00", maxPct: "89.99" },
      { grade: "B",  minPct: "70.00", maxPct: "79.99" },
      { grade: "C",  minPct: "60.00", maxPct: "69.99" },
      { grade: "D",  minPct: "50.00", maxPct: "59.99" },
      { grade: "E",  minPct: "40.00", maxPct: "49.99" },
      { grade: "U",  minPct: "0.00",  maxPct: "39.99", isPass: false },
    ],
  },
  {
    code: "descriptive",
    name: "Descriptive (Excellent / Good / …)",
    scaleType: "descriptive",
    bands: [
      { grade: "Excellent",         minPct: "90.00", maxPct: "100.00" },
      { grade: "Very Good",         minPct: "80.00", maxPct: "89.99" },
      { grade: "Good",              minPct: "70.00", maxPct: "79.99" },
      { grade: "Satisfactory",      minPct: "60.00", maxPct: "69.99" },
      { grade: "Needs Improvement", minPct: "0.00",  maxPct: "59.99", isPass: false },
    ],
  },
];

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
        studentLimit: p.studentLimit,
      })
      .onConflictDoUpdate({
        target: plans.code,
        set: {
          name: p.name,
          description: p.description,
          trialDays: p.trialDays,
          isDefaultTrial: p.isDefaultTrial,
          displayOrder: p.displayOrder,
          studentLimit: p.studentLimit,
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

  // System grading scales (institution_id IS NULL, is_system = true). Tenants
  // can author their own scales later — those have institution_id set and
  // are NOT touched by this seed.
  let scaleCount = 0;
  let bandCount = 0;
  for (const s of GRADING_SCALE_SEEDS) {
    const [existing] = await db
      .select({ id: gradingScales.id })
      .from(gradingScales)
      .where(and(eq(gradingScales.code, s.code), isNull(gradingScales.institutionId)))
      .limit(1);

    let scaleId: string;
    if (existing) {
      scaleId = existing.id;
      await db
        .update(gradingScales)
        .set({
          name: s.name,
          scaleType: s.scaleType,
          isSystem: true,
          updatedAt: new Date(),
        })
        .where(eq(gradingScales.id, scaleId));
    } else {
      const [created] = await db
        .insert(gradingScales)
        .values({
          institutionId: null,
          code: s.code,
          name: s.name,
          scaleType: s.scaleType,
          isSystem: true,
        })
        .returning({ id: gradingScales.id });
      if (!created) throw new Error(`Failed to insert grading scale ${s.code}`);
      scaleId = created.id;
    }
    scaleCount++;

    // Bands: replace-on-seed. Easier than diffing — there are <12 bands per
    // scale and the table has no FKs pointing at it from anything that's
    // tenant-scoped (yet).
    await db.delete(gradeBands).where(eq(gradeBands.gradingScaleId, scaleId));
    if (s.bands.length) {
      await db.insert(gradeBands).values(
        s.bands.map((b, idx) => ({
          gradingScaleId: scaleId,
          grade: b.grade,
          gp: b.gp ?? null,
          minPct: b.minPct,
          maxPct: b.maxPct,
          isPass: b.isPass ?? true,
          displayOrder: idx,
        })),
      );
      bandCount += s.bands.length;
    }
  }

  console.log(`Seed complete:`);
  console.log(`  plans:    ${allPlans.length}`);
  console.log(`  features: ${allFeatures.length}`);
  console.log(`  mappings: ${allMappings.length} (intended ${mappingCount})`);
  console.log(`  grading_scales (system): ${scaleCount}`);
  console.log(`  grade_bands:             ${bandCount}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
