// Subscription helpers used by middleware (gate access by plan/trial state) and
// by tRPC procedures (feature-flag specific endpoints). Pure DB reads + small
// pure functions; no caching here — the caller decides whether to memoize.
import { eq, inArray } from "drizzle-orm";
import type { db as DB } from "@/db";
import { subscriptions, planFeatures, features } from "@/db/schema/billing";
import type { Subscription } from "@/db/schema/billing";

type SubscriptionLike = Pick<Subscription, "status" | "trialEndsAt">;

export function isSubscriptionUsable(sub: SubscriptionLike | null | undefined): boolean {
  if (!sub) return false;
  if (sub.status === "active") return true;
  if (sub.status === "trialing") {
    if (!sub.trialEndsAt) return true;
    return sub.trialEndsAt.getTime() > Date.now();
  }
  return false;
}

export function daysUntilTrialEnds(sub: SubscriptionLike | null | undefined): number | null {
  if (!sub || sub.status !== "trialing" || !sub.trialEndsAt) return null;
  const ms = sub.trialEndsAt.getTime() - Date.now();
  return Math.ceil(ms / (1000 * 60 * 60 * 24));
}

export async function getInstitutionFeatures(
  database: typeof DB,
  institutionId: string,
): Promise<Set<string>> {
  const subRows = await database
    .select({ planId: subscriptions.planId })
    .from(subscriptions)
    .where(eq(subscriptions.institutionId, institutionId))
    .limit(1);
  const planId = subRows[0]?.planId;
  if (!planId) return new Set();

  const featureRows = await database
    .select({ code: features.code })
    .from(planFeatures)
    .innerJoin(features, eq(planFeatures.featureId, features.id))
    .where(inArray(planFeatures.planId, [planId]));

  return new Set(featureRows.map((r) => r.code));
}

export async function hasFeature(
  database: typeof DB,
  institutionId: string,
  featureCode: string,
): Promise<boolean> {
  const set = await getInstitutionFeatures(database, institutionId);
  return set.has(featureCode);
}
