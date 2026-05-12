// Authenticated, tenant-scoped shell. Three layers of gate before any
// children render:
//   1. Session — proxy already verified the cookie; we re-resolve the user.
//   2. Onboarding — owner with onboardingCompletedAt = NULL goes back to
//      /onboarding regardless of subscription state.
//   3. Subscription — non-usable states redirect to the matching public
//      gate page (subscription-expired / subscription-cancelled).
//
// Platform admins skip the gate; impersonation surfaces an amber banner
// and (when the impersonated tenant's subscription is non-usable) a
// follow-up note so the admin knows they're seeing a degraded shell.
//
// After the gates pass, we render the OwnerShell — sidebar, header,
// branch switcher, avatar dropdown — and slot the page into <main>.
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { eq, and, asc, count } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { sessions, users } from "@/db/schema/auth";
import { institutions } from "@/db/schema/institutions";
import { branches } from "@/db/schema/branches";
import { memberships } from "@/db/schema/memberships";
import { ImpersonationBanner } from "@/components/admin/impersonation-banner";
import { FeedbackButton } from "@/components/feedback/feedback-button";
import { OwnerShell } from "@/components/owner/shell";
import { getSubscriptionState, isUsable, type SubscriptionState } from "@/lib/subscription";

// Compute days-left if the resolved state is a usable trialing
// subscription. Returns null for active / expired / non-trial states so
// the banner stays hidden.
function trialDaysLeftFor(state: SubscriptionState): number | null {
  if (state.kind !== "usable") return null;
  const sub = state.subscription;
  if (sub.status !== "trialing" || !sub.trialEndsAt) return null;
  const ms = sub.trialEndsAt.getTime() - Date.now();
  return Math.max(0, Math.ceil(ms / (1000 * 60 * 60 * 24)));
}
import type { Role } from "@/lib/permissions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) redirect("/sign-in");

  const [userRow] = await db
    .select({
      isPlatformAdmin: users.isPlatformAdmin,
      kind: users.kind,
      name: users.name,
      email: users.email,
    })
    .from(users)
    .where(eq(users.id, session.user.id))
    .limit(1);
  const isPlatformAdmin = !!userRow?.isPlatformAdmin;

  // Branch service users never see the owner shell. Punt them to
  // their own branch dashboard so a stale tab / URL paste can't reach
  // /dashboard, /branches, /settings/team, etc.
  if (userRow?.kind === "branch" && !isPlatformAdmin) {
    const [home] = await db
      .select({ id: branches.id })
      .from(branches)
      .where(eq(branches.loginUserId, session.user.id))
      .limit(1);
    if (home) redirect(`/b/${home.id}/dashboard`);
    redirect("/sign-in/branch");
  }

  // Read impersonation metadata directly from the session row — Better-Auth
  // doesn't surface our custom columns through getSession.
  const [sessionRow] = await db
    .select({
      id: sessions.id,
      impersonatedInstitutionId: sessions.impersonatedInstitutionId,
      impersonationExpiresAt: sessions.impersonationExpiresAt,
    })
    .from(sessions)
    .where(eq(sessions.id, session.session.id))
    .limit(1);

  let impersonation: { institutionId: string; institutionName: string } | null = null;
  if (
    sessionRow?.impersonatedInstitutionId &&
    sessionRow.impersonationExpiresAt &&
    sessionRow.impersonationExpiresAt.getTime() > Date.now()
  ) {
    const [inst] = await db
      .select({ id: institutions.id, name: institutions.name })
      .from(institutions)
      .where(eq(institutions.id, sessionRow.impersonatedInstitutionId))
      .limit(1);
    if (inst) impersonation = { institutionId: inst.id, institutionName: inst.name };
  }

  // Platform admins bypass the gate entirely. We render a minimal shell —
  // no owner sidebar, just the impersonation banner — because admins
  // don't have a tenant context to drive the owner UI.
  if (isPlatformAdmin) {
    let adminBanner: string | null = null;
    if (impersonation) {
      const state = await getSubscriptionState(db, impersonation.institutionId);
      if (!isUsable(state)) {
        adminBanner = `Tenant subscription: ${state.kind}. Viewing as platform admin.`;
      }
    }
    return (
      <div className="flex flex-1 flex-col">
        {impersonation && (
          <ImpersonationBanner
            institutionId={impersonation.institutionId}
            institutionName={impersonation.institutionName}
          />
        )}
        {adminBanner && (
          <div className="border-b border-warning/40 bg-warning-bg px-4 py-2 text-sm text-warning-fg">
            {adminBanner}
          </div>
        )}
        {children}
        <FeedbackButton />
      </div>
    );
  }

  // Non-admin users: resolve their primary institution from the first
  // active membership.
  const [membership] = await db
    .select({
      institutionId: memberships.institutionId,
      role: memberships.role,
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

  const [institution] = await db
    .select()
    .from(institutions)
    .where(eq(institutions.id, membership.institutionId))
    .limit(1);
  if (!institution) redirect("/onboarding");
  if (!institution.onboardingCompletedAt) redirect("/onboarding");

  const state = await getSubscriptionState(db, institution.id);
  redirectIfBlocked(state);

  // The owner shell no longer carries a branch switcher (owners cross into
  // a branch via /branches), so we only need the membership count for the
  // "Switch institution" dropdown item.
  const [{ membershipCount }] = await db
    .select({ membershipCount: count() })
    .from(memberships)
    .where(
      and(
        eq(memberships.userId, session.user.id),
        eq(memberships.isActive, true),
      ),
    );

  return (
    <>
      {impersonation && (
        <ImpersonationBanner
          institutionId={impersonation.institutionId}
          institutionName={impersonation.institutionName}
        />
      )}
      <OwnerShell
        institutionName={institution.name}
        role={membership.role as Role}
        user={{
          name: userRow?.name ?? session.user.name,
          email: userRow?.email ?? session.user.email,
        }}
        membershipCount={Number(membershipCount)}
        trialDaysLeft={trialDaysLeftFor(state)}
        branding={{
          primary: institution.primaryColorOverride,
          accent: institution.accentColorOverride,
          logoUrl: institution.logoUrl,
        }}
      >
        {children}
      </OwnerShell>
      <FeedbackButton />
    </>
  );
}

function redirectIfBlocked(state: SubscriptionState): void {
  switch (state.kind) {
    case "usable":
      return;
    case "trial-expired":
      redirect("/subscription-expired?reason=trial-expired");
    case "cancelled":
      redirect("/subscription-cancelled");
    case "expired":
      redirect("/subscription-expired?reason=expired");
    case "past-due":
      redirect("/subscription-expired?reason=past-due");
    case "no-subscription":
      redirect("/subscription-expired?reason=no-subscription");
  }
}
