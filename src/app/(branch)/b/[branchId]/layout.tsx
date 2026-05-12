// Branch shell server layout. Five gates before any branch UI renders:
//   1. Session — proxy already verified the cookie; we re-resolve the user.
//   2. Branch — must exist, belong to the current tenant, and be active.
//   3. Tenant onboarding — same redirect target as the (app) layout if
//      the institution hasn't finished the wizard.
//   4. Access — owner / hr / platform admin can enter ANY branch in their
//      institution; everyone else needs a membership scoped to this branch
//      (or a NULL branchId institution-wide membership).
//   5. Subscription — non-usable states redirect to the matching gate page,
//      mirroring the (app) layout's behaviour.
//
// On success we hand the BranchShell the branch row + the cross-branch
// switcher list (only populated for super-users; everyone else gets null
// and the switcher stays hidden).
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { eq, and, asc, isNull, or } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { sessions, users } from "@/db/schema/auth";
import { institutions } from "@/db/schema/institutions";
import { memberships } from "@/db/schema/memberships";
import { branches } from "@/db/schema/branches";
import { ImpersonationBanner } from "@/components/admin/impersonation-banner";
import { FeedbackButton } from "@/components/feedback/feedback-button";
import { BranchShell } from "@/components/branch/shell";
import { getSubscriptionState, isUsable, type SubscriptionState } from "@/lib/subscription";

function trialDaysLeftFor(state: SubscriptionState): number | null {
  if (state.kind !== "usable") return null;
  const sub = state.subscription;
  if (sub.status !== "trialing" || !sub.trialEndsAt) return null;
  const ms = sub.trialEndsAt.getTime() - Date.now();
  return Math.max(0, Math.ceil(ms / (1000 * 60 * 60 * 24)));
}
import type { Role } from "@/lib/permissions";

// HR is the only "super user" left at the layout level — they can roam
// any branch within their institution to manage staff. Owners are
// architecturally barred from the branch shell; they see read-only
// summaries at /branches/<id>/summary.
const SUPER_USER_ROLES = new Set<Role>(["hr"]);

export default async function BranchLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ branchId: string }>;
}) {
  const { branchId } = await params;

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
  const isBranchSession = userRow?.kind === "branch";

  // Impersonation metadata — same lookup as the (app) layout. Used to show
  // the amber banner so admins know they're in degraded mode.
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

  // Resolve the branch row first — we need its institutionId to scope the
  // membership lookup.
  const [branch] = await db
    .select()
    .from(branches)
    .where(eq(branches.id, branchId))
    .limit(1);
  if (!branch || !branch.isActive) {
    redirect("/dashboard?error=branch_not_found");
  }

  const [institution] = await db
    .select()
    .from(institutions)
    .where(eq(institutions.id, branch.institutionId))
    .limit(1);
  if (!institution) {
    redirect("/dashboard?error=branch_not_found");
  }

  // Platform admins skip onboarding + access checks entirely. They still
  // see the branch shell so they can debug a tenant in any state.
  if (isPlatformAdmin) {
    return (
      <>
        {impersonation && (
          <ImpersonationBanner
            institutionId={impersonation.institutionId}
            institutionName={impersonation.institutionName}
          />
        )}
        <BranchShell
          institutionName={institution.name}
          branchName={branch.name}
          branchId={branch.id}
          role={"owner" as Role}
          user={{
            name: userRow?.name ?? session.user.name,
            email: userRow?.email ?? session.user.email,
          }}
          switcherBranches={await loadSwitcherBranches(institution.id)}
          isSuperUser
          branding={{
            primary: institution.primaryColorOverride,
            accent: institution.accentColorOverride,
            logoUrl: institution.logoUrl,
          }}
        >
          {children}
        </BranchShell>
        <FeedbackButton />
      </>
    );
  }

  if (!institution.onboardingCompletedAt) redirect("/onboarding");

  // Branch sign-in path. The session belongs to a service user
  // (users.kind = 'branch') auto-minted when the owner set
  // credentials. Service users have no memberships row — we synthesize
  // role='branch_admin' if the linked branch matches the URL, and
  // bounce to their own branch if they tried to URL-paste another's.
  if (isBranchSession) {
    const [own] = await db
      .select({ id: branches.id })
      .from(branches)
      .where(eq(branches.loginUserId, session.user.id))
      .limit(1);
    if (!own) redirect("/sign-in/branch");
    if (own.id !== branchId) redirect(`/b/${own.id}/dashboard`);
    if (!branch.loginEnabled) redirect("/sign-in/branch");

    const state = await getSubscriptionState(db, institution.id);
    redirectIfBlocked(state);

    return (
      <>
        {impersonation && (
          <ImpersonationBanner
            institutionId={impersonation.institutionId}
            institutionName={impersonation.institutionName}
          />
        )}
        <BranchShell
          institutionName={institution.name}
          branchName={branch.name}
          branchId={branch.id}
          role={"branch_admin" as Role}
          user={{
            name: "Branch admin",
            email: userRow?.email ?? session.user.email,
          }}
          switcherBranches={null}
          isSuperUser={false}
          isBranchSession
          trialDaysLeft={trialDaysLeftFor(state)}
          branding={{
            primary: institution.primaryColorOverride,
            accent: institution.accentColorOverride,
            logoUrl: institution.logoUrl,
          }}
        >
          {children}
        </BranchShell>
        <FeedbackButton />
      </>
    );
  }

  // Find an active membership for this user that grants access to this
  // branch. Either:
  //   - A super-user role (owner / hr) within this institution — they can
  //     enter any branch.
  //   - A membership scoped to this exact branch.
  //   - An institution-wide membership (branchId IS NULL) — usually means
  //     a non-owner who covers all branches (rare today).
  const userMemberships = await db
    .select()
    .from(memberships)
    .where(
      and(
        eq(memberships.userId, session.user.id),
        eq(memberships.institutionId, institution.id),
        eq(memberships.isActive, true),
        or(eq(memberships.branchId, branchId), isNull(memberships.branchId)),
      ),
    );

  if (userMemberships.length === 0) {
    redirect("/dashboard?error=branch_not_found");
  }

  // Pick the most permissive membership: super-user > branch-scoped >
  // institution-wide. Sort by role-priority and take the head.
  const ROLE_PRIORITY: Record<string, number> = {
    owner: 0,
    hr: 1,
    branch_admin: 2,
    academic_coordinator: 3,
    accountant: 4,
    receptionist: 5,
    class_teacher: 6,
    teacher: 7,
    student: 8,
    parent: 9,
  };
  const sorted = [...userMemberships].sort(
    (a, b) => (ROLE_PRIORITY[a.role] ?? 99) - (ROLE_PRIORITY[b.role] ?? 99),
  );
  const effective = sorted[0];
  const role = effective.role as Role;

  // Architecture pivot: owners cannot enter the branch shell. They
  // manage strategically from /dashboard + /branches and drill into
  // /branches/<id>/summary for a read-only per-branch view. Platform
  // admins were short-circuited above, so this redirect only fires for
  // real institution owners.
  if (role === "owner") {
    redirect(`/branches/${branchId}/summary`);
  }

  // Subscription gate — same redirect map as the (app) layout. Non-usable
  // states never reach the operational shell.
  const state = await getSubscriptionState(db, institution.id);
  redirectIfBlocked(state);

  const isSuperUser = SUPER_USER_ROLES.has(role);
  const switcherBranches = isSuperUser
    ? await loadSwitcherBranches(institution.id)
    : null;

  return (
    <>
      {impersonation && (
        <ImpersonationBanner
          institutionId={impersonation.institutionId}
          institutionName={impersonation.institutionName}
        />
      )}
      <BranchShell
        institutionName={institution.name}
        branchName={branch.name}
        branchId={branch.id}
        role={role}
        user={{
          name: userRow?.name ?? session.user.name,
          email: userRow?.email ?? session.user.email,
        }}
        switcherBranches={switcherBranches}
        isSuperUser={isSuperUser}
        trialDaysLeft={trialDaysLeftFor(state)}
      >
        {children}
      </BranchShell>
      <FeedbackButton />
    </>
  );
}

async function loadSwitcherBranches(institutionId: string) {
  const rows = await db
    .select({
      id: branches.id,
      name: branches.name,
      code: branches.code,
      isHeadOffice: branches.isHeadOffice,
    })
    .from(branches)
    .where(
      and(
        eq(branches.institutionId, institutionId),
        eq(branches.isActive, true),
      ),
    )
    .orderBy(asc(branches.name));
  return rows.sort((a, b) => Number(b.isHeadOffice) - Number(a.isHeadOffice));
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
  // exhaustiveness — TS will complain if a new SubscriptionState kind lands.
  void (isUsable(state));
}
