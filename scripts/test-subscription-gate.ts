// One-shot manual verification of the subscription gate. Creates a temporary
// institution + trial subscription, flips trial_ends_at into the past + future,
// and asserts getSubscriptionState() returns the right discriminated union
// kind for each. Cleans up the test rows on exit (success or failure).
//
// Run with: pnpm tsx scripts/test-subscription-gate.ts
import "../src/db/loadEnv";
import { eq } from "drizzle-orm";
import { db, pool } from "../src/db";
import { institutions } from "../src/db/schema/institutions";
import { plans, subscriptions } from "../src/db/schema/billing";
import { getSubscriptionState, isUsable } from "../src/lib/subscription";

async function main() {
  const slug = `test-gate-${Date.now()}`;
  const [trialPlan] = await db.select().from(plans).where(eq(plans.code, "trial")).limit(1);
  if (!trialPlan) throw new Error("Trial plan not seeded");

  const [inst] = await db
    .insert(institutions)
    .values({ slug, name: "Gate Test Inst", subscriptionStatus: "trialing" })
    .returning();

  try {
    const past = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const future = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);

    await db.insert(subscriptions).values({
      institutionId: inst.id,
      planId: trialPlan.id,
      status: "trialing",
      trialStartedAt: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000),
      trialEndsAt: past,
    });

    let state = await getSubscriptionState(db, inst.id);
    console.log("[1] trialing + past trial_ends_at →", state.kind);
    console.log("    isUsable =", isUsable(state));
    if (state.kind !== "trial-expired") throw new Error(`expected trial-expired, got ${state.kind}`);
    if (isUsable(state)) throw new Error("expected NOT usable");

    await db
      .update(subscriptions)
      .set({ trialEndsAt: future })
      .where(eq(subscriptions.institutionId, inst.id));

    state = await getSubscriptionState(db, inst.id);
    console.log("[2] trialing + future trial_ends_at →", state.kind);
    console.log("    isUsable =", isUsable(state));
    if (state.kind !== "usable") throw new Error(`expected usable, got ${state.kind}`);
    if (!isUsable(state)) throw new Error("expected usable");

    await db
      .update(subscriptions)
      .set({ status: "cancelled", cancelledAt: new Date() })
      .where(eq(subscriptions.institutionId, inst.id));

    state = await getSubscriptionState(db, inst.id);
    console.log("[3] cancelled →", state.kind);
    if (state.kind !== "cancelled") throw new Error(`expected cancelled, got ${state.kind}`);

    await db
      .update(subscriptions)
      .set({ status: "expired", cancelledAt: null })
      .where(eq(subscriptions.institutionId, inst.id));

    state = await getSubscriptionState(db, inst.id);
    console.log("[4] expired →", state.kind);
    if (state.kind !== "expired") throw new Error(`expected expired, got ${state.kind}`);

    console.log("\nAll subscription gate states resolved correctly.");
  } finally {
    await db.delete(subscriptions).where(eq(subscriptions.institutionId, inst.id));
    await db.delete(institutions).where(eq(institutions.id, inst.id));
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
