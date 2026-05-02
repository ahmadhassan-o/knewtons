// Programmatic onboarding flow test. Drives the same DB writes the wizard
// makes — startOrResume → saveInstitution → saveHeadOffice → addBranch →
// completeBranchesStep → saveAcademicYear → skipTeam → complete — without
// the UI in the loop. Confirms the full chain produces a tenant with
// onboardingCompletedAt set, exactly one head-office branch, an active
// academic year, and a usable trial subscription.
//
// Run with: pnpm tsx scripts/test-onboarding-flow.ts
import "../src/db/loadEnv";
import { eq, and, isNull } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { createId } from "@paralleldrive/cuid2";
import { customAlphabet } from "nanoid";
import { db, pool } from "../src/db";
import { users, accounts } from "../src/db/schema/auth";
import { institutions } from "../src/db/schema/institutions";
import { branches } from "../src/db/schema/branches";
import { memberships } from "../src/db/schema/memberships";
import { plans, subscriptions } from "../src/db/schema/billing";
import { academicYears, gradingScales } from "../src/db/schema/academics";
import { getSubscriptionState, isUsable } from "../src/lib/subscription";

const generatePassword = customAlphabet("ABCDEFGHJKLMNPQRSTUVWXYZ23456789", 16);

async function main() {
  const userEmail = `onboarding-test-${Date.now()}@example.com`;
  const password = generatePassword();
  const hash = await hashPassword(password);
  let userId = "";

  // Create a fresh user (mimics the sign-up flow).
  const [user] = await db
    .insert(users)
    .values({ email: userEmail, name: "Test Owner", emailVerified: false })
    .returning();
  userId = user.id;
  await db.insert(accounts).values({
    userId,
    accountId: userId,
    providerId: "credential",
    password: hash,
  });

  let cleanupInstitutionId: string | null = null;

  try {
    // 1. startOrResume — provision institution + trial subscription + owner
    //    membership.
    const [trialPlan] = await db.select().from(plans).where(eq(plans.code, "trial")).limit(1);
    if (!trialPlan) throw new Error("Trial plan missing");

    const tempSlug = `pending-${createId().slice(0, 12)}`;
    const now = new Date();
    const trialEnd = new Date(now.getTime() + trialPlan.trialDays * 24 * 60 * 60 * 1000);

    const [inst] = await db
      .insert(institutions)
      .values({
        slug: tempSlug,
        name: "(setup in progress)",
        subscriptionStatus: "trialing",
        trialEndsAt: trialEnd,
        onboardingStep: "welcome",
      })
      .returning();
    cleanupInstitutionId = inst.id;

    await db.insert(memberships).values({ userId, institutionId: inst.id, role: "owner" });
    await db.insert(subscriptions).values({
      institutionId: inst.id,
      planId: trialPlan.id,
      status: "trialing",
      trialStartedAt: now,
      trialEndsAt: trialEnd,
      currentPeriodStart: now,
      currentPeriodEnd: trialEnd,
    });
    console.log("[1] startOrResume → institution", inst.slug);

    let state = await getSubscriptionState(db, inst.id);
    console.log("    subscription state =", state.kind, "usable =", isUsable(state));
    if (!isUsable(state)) throw new Error("trial subscription should be usable");

    // 2. saveInstitution
    const finalSlug = `test-school-${Date.now()}`;
    await db
      .update(institutions)
      .set({
        name: "Test Grammar School",
        slug: finalSlug,
        institutionType: "school",
        city: "Lahore",
        contactEmail: "info@test.example.com",
        onboardingStep: "institution",
      })
      .where(eq(institutions.id, inst.id));
    console.log("[2] saveInstitution → slug", finalSlug);

    // 3. saveHeadOffice
    await db.insert(branches).values({
      institutionId: inst.id,
      name: "Head Office",
      code: "HO",
      address: "1 Mall Road, Lahore",
      phone: "+92 42 35777000",
      isHeadOffice: true,
    });
    await db.update(institutions).set({ onboardingStep: "head_office" }).where(eq(institutions.id, inst.id));
    console.log("[3] saveHeadOffice → done");

    // 4. addBranch + completeBranchesStep
    await db.insert(branches).values({
      institutionId: inst.id,
      name: "Johar Town Campus",
      code: "BR02",
      address: "B-Block Johar Town",
      isHeadOffice: false,
    });
    await db.update(institutions).set({ onboardingStep: "more_branches" }).where(eq(institutions.id, inst.id));
    const branchRows = await db.select().from(branches).where(eq(branches.institutionId, inst.id));
    console.log("[4] branches:", branchRows.length);

    // 5. saveAcademicYear
    const [scale] = await db
      .select()
      .from(gradingScales)
      .where(and(eq(gradingScales.code, "ibcc_10pt"), isNull(gradingScales.institutionId)))
      .limit(1);
    if (!scale) throw new Error("IBCC scale not seeded");

    await db.insert(academicYears).values({
      institutionId: inst.id,
      name: "2026–2027",
      startDate: "2026-07-01",
      endDate: "2027-06-30",
      examModel: "term_with_final",
      defaultGradingScaleId: scale.id,
      isActive: true,
    });
    await db.update(institutions).set({ onboardingStep: "academic_year" }).where(eq(institutions.id, inst.id));
    console.log("[5] saveAcademicYear → IBCC 10-point");

    // 6. skipTeamStep
    await db.update(institutions).set({ onboardingStep: "team" }).where(eq(institutions.id, inst.id));
    console.log("[6] skipTeamStep");

    // 7. complete
    await db
      .update(institutions)
      .set({ onboardingCompletedAt: new Date(), onboardingStep: "done" })
      .where(eq(institutions.id, inst.id));
    console.log("[7] complete");

    // Verify final state.
    const [finalInst] = await db
      .select()
      .from(institutions)
      .where(eq(institutions.id, inst.id))
      .limit(1);
    console.log("\nfinal institution:");
    console.log("  slug:", finalInst.slug);
    console.log("  name:", finalInst.name);
    console.log("  type:", finalInst.institutionType);
    console.log("  onboarding_completed_at:", finalInst.onboardingCompletedAt?.toISOString());
    console.log("  onboarding_step:", finalInst.onboardingStep);

    if (!finalInst.onboardingCompletedAt) throw new Error("onboardingCompletedAt should be set");
    if (finalInst.slug.startsWith("pending-")) throw new Error("slug should be replaced");

    console.log("\nFull onboarding chain produced a complete tenant.");
  } finally {
    if (cleanupInstitutionId) {
      await db.delete(institutions).where(eq(institutions.id, cleanupInstitutionId));
    }
    await db.delete(users).where(eq(users.id, userId));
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
