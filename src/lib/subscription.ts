// Subscription helpers used by middleware (gate access by plan/trial state) and
// by tRPC procedures (feature-flag specific endpoints). Pure DB reads + small
// pure functions; no caching here — the caller decides whether to memoize.
//
// IMPORTANT: import the schema barrel (`@/db/schema`), not `@/db/schema/billing`
// directly. billing.ts ↔ institutions.ts have a circular reference (institutions
// uses `subscriptionStatusEnum`, which is exported from billing). Entering the
// cycle through the barrel evaluates auth → institutions → billing in the order
// that resolves the TDZ; entering through billing directly breaks at boot.
import { eq, inArray } from "drizzle-orm";
import type { db as DB } from "@/db";
import { subscriptions, plans, planFeatures, features } from "@/db/schema";
import type { Plan, Subscription } from "@/db/schema";

type SubscriptionLike = Pick<Subscription, "status" | "trialEndsAt">;

// Discriminated union the subscription gate emits. Any non-"usable" kind blocks
// tenant access; the (app) layout maps each kind to a redirect target.
export type SubscriptionState =
  | { kind: "usable"; plan: Plan; subscription: Subscription }
  | { kind: "trial-expired"; trialEndedAt: Date }
  | { kind: "cancelled"; cancelledAt: Date }
  | { kind: "expired" }
  | { kind: "past-due"; daysOverdue: number }
  | { kind: "no-subscription" };

export async function getSubscriptionState(
  database: typeof DB,
  institutionId: string,
): Promise<SubscriptionState> {
  const [sub] = await database
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.institutionId, institutionId))
    .limit(1);
  if (!sub) return { kind: "no-subscription" };

  const [plan] = await database
    .select()
    .from(plans)
    .where(eq(plans.id, sub.planId))
    .limit(1);
  if (!plan) return { kind: "no-subscription" };

  const now = Date.now();

  if (sub.status === "trialing") {
    if (sub.trialEndsAt && sub.trialEndsAt.getTime() <= now) {
      return { kind: "trial-expired", trialEndedAt: sub.trialEndsAt };
    }
    return { kind: "usable", plan, subscription: sub };
  }

  if (sub.status === "active") {
    return { kind: "usable", plan, subscription: sub };
  }

  if (sub.status === "cancelled") {
    return {
      kind: "cancelled",
      cancelledAt: sub.cancelledAt ?? sub.updatedAt,
    };
  }

  if (sub.status === "past_due") {
    const periodEnd = sub.currentPeriodEnd?.getTime() ?? now;
    const daysOverdue = Math.max(
      0,
      Math.floor((now - periodEnd) / (1000 * 60 * 60 * 24)),
    );
    return { kind: "past-due", daysOverdue };
  }

  if (sub.status === "expired") {
    return { kind: "expired" };
  }

  return { kind: "expired" };
}

export function isUsable(state: SubscriptionState): boolean {
  return state.kind === "usable";
}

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
