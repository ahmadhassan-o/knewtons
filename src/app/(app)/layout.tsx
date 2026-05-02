// Authenticated, tenant-scoped shell. Enforces the subscription state gate:
// the proxy proves a session cookie exists, this layout proves the user has
// a usable subscription (or a reason to redirect to a public gate page).
//
// Platform admins bypass the gate entirely — they can view a tenant in any
// state, and we surface a small banner when the subscription is non-usable
// so they know they're seeing a degraded shell.
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { eq, and, asc } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { sessions, users } from "@/db/schema/auth";
import { institutions } from "@/db/schema/institutions";
import { memberships } from "@/db/schema/memberships";
import { ImpersonationBanner } from "@/components/admin/impersonation-banner";
import { getSubscriptionState, isUsable, type SubscriptionState } from "@/lib/subscription";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) redirect("/sign-in");

  // Platform admin flag drives bypass logic.
  const [userRow] = await db
    .select({ isPlatformAdmin: users.isPlatformAdmin })
    .from(users)
    .where(eq(users.id, session.user.id))
    .limit(1);
  const isPlatformAdmin = !!userRow?.isPlatformAdmin;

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

  // Platform admins skip the subscription gate. We still compute state for
  // any institution they're impersonating so we can warn them when the
  // tenant they're viewing is in a non-usable state.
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
      </div>
    );
  }

  // Non-admin users: resolve their primary institution from the first active
  // membership. No memberships → onboarding wizard.
  const [membership] = await db
    .select({ institutionId: memberships.institutionId })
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

  // If the institution exists but onboarding hasn't been completed, send the
  // owner back into the wizard. The wizard is mounted under (public) so it's
  // not subject to this gate — visiting /onboarding directly Just Works.
  const [instStatus] = await db
    .select({
      onboardingCompletedAt: institutions.onboardingCompletedAt,
    })
    .from(institutions)
    .where(eq(institutions.id, membership.institutionId))
    .limit(1);
  if (instStatus && !instStatus.onboardingCompletedAt) {
    redirect("/onboarding");
  }

  const state = await getSubscriptionState(db, membership.institutionId);
  redirectIfBlocked(state);

  return (
    <div className="flex flex-1 flex-col">
      {impersonation && (
        <ImpersonationBanner
          institutionId={impersonation.institutionId}
          institutionName={impersonation.institutionName}
        />
      )}
      {children}
    </div>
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
