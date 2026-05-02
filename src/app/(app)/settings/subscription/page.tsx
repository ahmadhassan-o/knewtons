// Subscription settings page. Renders the current plan card, the
// included-features list, the four-plan compare grid, and the billing
// history empty state. Server-side throughout — no mutations live on this
// page; the "Upgrade plan" CTA is a mailto: until we wire real billing.
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import Link from "next/link";
import { eq, and, asc } from "drizzle-orm";
import { format, formatDistanceToNow } from "date-fns";
import { Check, X, Clock, ArrowRight, CreditCard, Sparkles } from "lucide-react";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { memberships } from "@/db/schema/memberships";
import { plans, features, planFeatures, subscriptions } from "@/db/schema/billing";
import { institutions } from "@/db/schema/institutions";
import { getSubscriptionState } from "@/lib/subscription";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

const STATUS_LABEL: Record<string, string> = {
  trialing: "Trialing",
  active: "Active",
  past_due: "Past due",
  cancelled: "Cancelled",
  expired: "Expired",
};

const STATUS_TINT: Record<string, string> = {
  trialing: "bg-info-bg text-info-fg ring-info/20",
  active: "bg-success-bg text-success-fg ring-success/20",
  past_due: "bg-warning-bg text-warning-fg ring-warning/20",
  cancelled: "bg-danger-bg text-danger-fg ring-danger/20",
  expired: "bg-danger-bg text-danger-fg ring-danger/20",
};

function daysFromNow(target: Date | null | undefined): number {
  if (!target) return 0;
  const ms = target.getTime() - Date.now();
  return Math.max(0, Math.ceil(ms / (1000 * 60 * 60 * 24)));
}

export default async function SubscriptionPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) redirect("/sign-in");

  const [membership] = await db
    .select({
      role: memberships.role,
      institutionId: memberships.institutionId,
    })
    .from(memberships)
    .where(
      and(
        eq(memberships.userId, session.user.id),
        eq(memberships.isActive, true),
      ),
    )
    .orderBy(asc(memberships.createdAt))
    .limit(1);
  if (!membership) redirect("/onboarding");

  const [
    [institution],
    [currentSub],
    allPlans,
    allFeatures,
    mappings,
    state,
  ] = await Promise.all([
    db
      .select()
      .from(institutions)
      .where(eq(institutions.id, membership.institutionId))
      .limit(1),
    db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.institutionId, membership.institutionId))
      .limit(1),
    db.select().from(plans).where(eq(plans.isActive, true)).orderBy(asc(plans.displayOrder)),
    db.select().from(features).orderBy(asc(features.category), asc(features.code)),
    db.select().from(planFeatures),
    getSubscriptionState(db, membership.institutionId),
  ]);
  if (!institution) redirect("/onboarding");

  const currentPlan = currentSub
    ? allPlans.find((p) => p.id === currentSub.planId) ?? null
    : null;

  // Map planId → set of feature codes.
  const codesByPlan = new Map<string, Set<string>>();
  for (const m of mappings) {
    const codeSet = codesByPlan.get(m.planId) ?? new Set<string>();
    const feature = allFeatures.find((f) => f.id === m.featureId);
    if (feature) codeSet.add(feature.code);
    codesByPlan.set(m.planId, codeSet);
  }
  const myFeatures = currentPlan ? codesByPlan.get(currentPlan.id) ?? new Set<string>() : new Set<string>();

  // For each feature, determine the smallest plan that includes it (used
  // for the "Available on Pro+" tooltip).
  function smallestPlanWithFeature(featureCode: string): string | null {
    for (const p of allPlans) {
      if (codesByPlan.get(p.id)?.has(featureCode)) return p.name;
    }
    return null;
  }

  const status = currentSub?.status ?? "trialing";
  const trialDaysLeft =
    state.kind === "usable" && state.subscription.status === "trialing"
      ? daysFromNow(state.subscription.trialEndsAt)
      : 0;

  return (
    <div>
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
          Subscription
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Your current plan, what's included, and how to upgrade.
        </p>
      </header>

      {/* Section 1 — Current plan */}
      <section className="mt-6 rounded-xl border border-border-soft bg-card p-6 shadow-[0_1px_0_rgba(20,26,16,0.03)]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
              Current plan
            </p>
            <p className="mt-2 flex items-center gap-3 text-3xl font-bold tracking-tight text-foreground">
              {currentPlan?.name ?? "Trial"}
              <span
                className={cn(
                  "rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] ring-1 ring-inset",
                  STATUS_TINT[status] ?? STATUS_TINT.trialing,
                )}
              >
                {STATUS_LABEL[status] ?? status}
              </span>
            </p>
            {status === "trialing" && currentSub?.trialEndsAt && (
              <div className="mt-4 max-w-md">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-foreground">
                    {trialDaysLeft} {trialDaysLeft === 1 ? "day" : "days"} left in trial
                  </span>
                  <span className="text-xs text-muted-foreground">
                    ends {format(currentSub.trialEndsAt, "MMM d, yyyy")}
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-background-subtle">
                  <div
                    className="h-full rounded-full bg-primary-600"
                    style={{
                      width: `${Math.max(
                        0,
                        Math.min(100, ((14 - trialDaysLeft) / 14) * 100),
                      )}%`,
                    }}
                  />
                </div>
              </div>
            )}
            {status === "active" && currentSub?.currentPeriodEnd && (
              <p className="mt-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground">
                <Clock className="size-3.5" />
                Active until {format(currentSub.currentPeriodEnd, "MMM d, yyyy")}
                <span className="text-tertiary-foreground">
                  · renews in {formatDistanceToNow(currentSub.currentPeriodEnd)}
                </span>
              </p>
            )}
          </div>
          <Link
            href={`mailto:hello@knewtons.pk?subject=${encodeURIComponent(
              `Upgrade plan request — ${institution.name}`,
            )}`}
          >
            <Button variant="action">
              Upgrade plan <ArrowRight className="size-4" />
            </Button>
          </Link>
        </div>
      </section>

      {/* Section 2 — Your features */}
      <section className="mt-6 rounded-xl border border-border-soft bg-card p-6 shadow-[0_1px_0_rgba(20,26,16,0.03)]">
        <div className="flex items-start gap-3">
          <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary-100 text-primary-700">
            <Sparkles className="size-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-foreground md:text-lg">
              What's included in your plan
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {myFeatures.size} of {allFeatures.length} features available on{" "}
              <strong className="text-foreground">{currentPlan?.name ?? "your plan"}</strong>.
            </p>
          </div>
        </div>

        <ul className="mt-5 grid gap-2 sm:grid-cols-2">
          {allFeatures.map((f) => {
            const included = myFeatures.has(f.code);
            const unlockOn = included ? null : smallestPlanWithFeature(f.code);
            return (
              <li
                key={f.id}
                title={
                  included
                    ? "Included in your plan"
                    : unlockOn
                      ? `Available on ${unlockOn}`
                      : "Not currently offered"
                }
                className={cn(
                  "flex items-start gap-3 rounded-lg border border-border-soft bg-background-subtle px-3 py-2.5 transition",
                  !included && "opacity-60",
                )}
              >
                <span
                  className={cn(
                    "grid size-5 shrink-0 place-items-center rounded-full",
                    included
                      ? "bg-success-bg text-success-fg"
                      : "bg-background-subtle text-tertiary-foreground ring-1 ring-border-soft",
                  )}
                >
                  {included ? (
                    <Check className="size-3" />
                  ) : (
                    <X className="size-3" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground">{f.name}</p>
                  {f.description && (
                    <p className="mt-0.5 text-xs text-muted-foreground">{f.description}</p>
                  )}
                </div>
                {!included && unlockOn && (
                  <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-primary-700">
                    {unlockOn}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {/* Section 3 — Compare plans */}
      <section className="mt-6">
        <h2 className="text-base font-semibold tracking-tight text-foreground md:text-lg">
          Compare plans
        </h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {allPlans.map((p) => {
            const codes = codesByPlan.get(p.id) ?? new Set<string>();
            const isCurrent = currentPlan?.id === p.id;
            const isPopular = p.code === "pro";
            return (
              <article
                key={p.id}
                className={cn(
                  "relative flex flex-col rounded-xl border bg-card p-5 transition hover:-translate-y-0.5 hover:shadow-[0_8px_24px_-12px_rgba(61,74,53,0.18)]",
                  isCurrent
                    ? "border-primary-600"
                    : isPopular
                      ? "border-accent"
                      : "border-border-soft",
                )}
              >
                {(isCurrent || isPopular) && (
                  <span
                    className={cn(
                      "absolute -top-2.5 right-4 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em]",
                      isCurrent
                        ? "bg-primary-700 text-primary-foreground"
                        : "bg-accent text-accent-foreground",
                    )}
                  >
                    {isCurrent ? "Current plan" : "Most popular"}
                  </span>
                )}
                <p className="text-base font-bold text-foreground">{p.name}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {p.code === "trial" ? "Free 14-day trial" : "Contact for pricing"}
                </p>
                <ul className="mt-4 flex-1 space-y-1.5">
                  {allFeatures.map((f) => {
                    const has = codes.has(f.code);
                    return (
                      <li
                        key={f.id}
                        className={cn(
                          "flex items-center gap-2 text-xs",
                          has ? "text-foreground" : "text-tertiary-foreground",
                        )}
                      >
                        {has ? (
                          <Check className="size-3 text-success-fg" />
                        ) : (
                          <X className="size-3" />
                        )}
                        <span className={cn(!has && "line-through")}>{f.name}</span>
                      </li>
                    );
                  })}
                </ul>
                <Link
                  href={`mailto:hello@knewtons.pk?subject=${encodeURIComponent(
                    `Plan inquiry — ${p.name}`,
                  )}`}
                  className="mt-5 block"
                >
                  <Button
                    variant={isCurrent ? "ghost" : isPopular ? "action" : "outline"}
                    className="w-full"
                    size="sm"
                  >
                    {isCurrent ? "You're on this plan" : "Contact us"}
                  </Button>
                </Link>
              </article>
            );
          })}
        </div>
      </section>

      {/* Section 4 — Billing history */}
      <section className="mt-6 rounded-xl border border-border-soft bg-card p-6 shadow-[0_1px_0_rgba(20,26,16,0.03)]">
        <div className="flex items-start gap-3">
          <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary-100 text-primary-700">
            <CreditCard className="size-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-foreground md:text-lg">
              Billing history
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              No invoices yet. Once payments are processed, they'll appear here.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
