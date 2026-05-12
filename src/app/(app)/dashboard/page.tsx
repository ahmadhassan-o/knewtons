// Owner dashboard. Institution-wide oversight: aggregate metrics across
// every branch, a "Your branches" widget that links into each branch's
// own dashboard, and the institution-level setup checklist. Operational
// quick actions live in the BRANCH dashboard now — this surface is for
// looking across branches, not doing day-to-day work.
//
// Branch-scoped users (branch_admin, accountant, …) who type /dashboard
// directly get punted to /b/<their-branch>/dashboard so they don't see a
// half-empty owner shell. Owners and HR stay here. Platform admins are
// already handled by the (app) layout.
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { eq, and, asc, count } from "drizzle-orm";
import { formatDistanceToNow } from "date-fns";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { institutions } from "@/db/schema/institutions";
import { memberships } from "@/db/schema/memberships";
import { branches } from "@/db/schema/branches";
import { academicYears } from "@/db/schema/academics";
import { classes } from "@/db/schema/classes";
import { getSubscriptionState } from "@/lib/subscription";
import {
  UserPlus,
  Receipt,
  Megaphone,
  Wallet,
  BarChart3,
  GitBranchPlus,
} from "lucide-react";
import { WelcomeStrip } from "@/components/owner/dashboard/welcome-strip";
import {
  OnboardingChecklist,
  type ChecklistItem,
} from "@/components/owner/dashboard/onboarding-checklist";
import { TrialCountdown } from "@/components/owner/dashboard/trial-countdown";
import { InstitutionOverview } from "@/components/owner/dashboard/institution-overview";
import { OwnerSpotlight } from "@/components/owner/dashboard/owner-spotlight";
import { OwnerPrimaryStat } from "@/components/owner/dashboard/primary-stat";
import { OwnerAlertPair } from "@/components/owner/dashboard/alert-pair";
import {
  ActivityWidget,
  type ActivityItem,
} from "@/components/owner/dashboard/activity-widget";
import { QuickActionsGrid } from "@/components/ui/quick-actions-grid";

const OWNER_SHELL_ROLES = new Set(["owner", "hr"]);

function firstName(name: string | null | undefined): string {
  if (!name) return "there";
  return name.split(/\s+/)[0] ?? name;
}

function daysFromNow(target: Date | null | undefined): number {
  if (!target) return 0;
  const ms = target.getTime() - Date.now();
  return Math.max(0, Math.ceil(ms / (1000 * 60 * 60 * 24)));
}

export default async function DashboardPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) redirect("/sign-in");
  const user = session.user;

  // Branch-scoped roles get redirected into their branch shell. Owners +
  // HR stay on the owner dashboard. Pick the first active membership by
  // createdAt for a stable answer.
  const [membership] = await db
    .select()
    .from(memberships)
    .where(
      and(
        eq(memberships.userId, user.id),
        eq(memberships.isActive, true),
      ),
    )
    .orderBy(asc(memberships.createdAt))
    .limit(1);
  if (!membership) return null;

  if (!OWNER_SHELL_ROLES.has(membership.role) && membership.branchId) {
    redirect(`/b/${membership.branchId}/dashboard`);
  }

  const [institution] = await db
    .select()
    .from(institutions)
    .where(eq(institutions.id, membership.institutionId))
    .limit(1);
  if (!institution) return null;

  // Owner-shell reads needed for the checklist + activity feed. The
  // cross-branch aggregate widgets fetch their own data via
  // owner.* tRPC procedures — keeps this server component lean.
  const [
    branchRows,
    activeBranchesRow,
    activeMembershipsRow,
    yearRows,
    subState,
    classCountTotalRow,
  ] = await Promise.all([
    db
      .select({
        id: branches.id,
        name: branches.name,
        code: branches.code,
        isHeadOffice: branches.isHeadOffice,
        isActive: branches.isActive,
        createdAt: branches.createdAt,
      })
      .from(branches)
      .where(eq(branches.institutionId, institution.id))
      .orderBy(asc(branches.createdAt)),
    db
      .select({ n: count() })
      .from(branches)
      .where(
        and(
          eq(branches.institutionId, institution.id),
          eq(branches.isActive, true),
        ),
      ),
    db
      .select({ n: count() })
      .from(memberships)
      .where(
        and(
          eq(memberships.institutionId, institution.id),
          eq(memberships.isActive, true),
        ),
      ),
    db
      .select()
      .from(academicYears)
      .where(eq(academicYears.institutionId, institution.id))
      .orderBy(asc(academicYears.createdAt))
      .limit(1),
    getSubscriptionState(db, institution.id),
    db.select({ n: count() }).from(classes).where(eq(classes.isActive, true)),
  ]);

  // Owner count drives the "team invited" check — owners predate the
  // invite flow (acceptedAt = null), so we count them separately and
  // compare to the total membership count.
  const [{ ownerCount }] = await db
    .select({ ownerCount: count() })
    .from(memberships)
    .where(
      and(
        eq(memberships.institutionId, institution.id),
        eq(memberships.isActive, true),
        eq(memberships.role, "owner"),
      ),
    );

  const totalActiveBranches = Number(activeBranchesRow[0].n);
  const totalActiveMemberships = Number(activeMembershipsRow[0].n);
  const teamInvited = totalActiveMemberships > Number(ownerCount);

  const academicYear = yearRows[0] ?? null;
  const totalActiveClasses = Number(classCountTotalRow[0]?.n ?? 0);

  const checklist: ChecklistItem[] = [
    { label: "Institution details set", done: !!institution.institutionType },
    { label: "Head office added", done: branchRows.some((b) => b.isHeadOffice) },
    {
      label: "Add additional branches",
      done: branchRows.filter((b) => b.isActive).length > 1,
      href: "/branches",
    },
    {
      label: "Set up classes in head office",
      done: totalActiveClasses > 0,
      href: "/branches",
    },
    { label: "Invite team members", done: teamInvited, href: "/settings/team" },
    { label: "Academic year configured", done: !!academicYear },
  ];

  // Activity feed seed: institution creation, head office, academic year,
  // team invites. Newest first, capped at 6 items.
  const activity: ActivityItem[] = [];
  const headOffice = branchRows.find((b) => b.isHeadOffice);
  if (institution.createdAt) {
    activity.push({
      kind: "institution",
      message: `${institution.name} created`,
      time: formatDistanceToNow(institution.createdAt, { addSuffix: true }),
    });
  }
  if (headOffice) {
    activity.push({
      kind: "branch",
      message: `${headOffice.name} set up as head office`,
      time: formatDistanceToNow(headOffice.createdAt, { addSuffix: true }),
    });
  }
  if (academicYear) {
    activity.push({
      kind: "academic_year",
      message: `Academic year ${academicYear.name} configured`,
      time: formatDistanceToNow(academicYear.createdAt, { addSuffix: true }),
    });
  }
  if (teamInvited) {
    activity.push({
      kind: "team",
      message: "Team member invited",
      time: "recently",
    });
  }
  // Always end with a forward-looking marker so the feed doesn't feel
  // dead in fresh tenants.
  activity.push({ kind: "wait", message: "Awaiting your first students", time: "—" });

  // Trial countdown: only shown when subscription is in trialing state and
  // a trialEndsAt is set in the future. We pull totalDays from the active
  // plan if available; default to 14 to match the seed.
  const showTrial =
    subState.kind === "usable" &&
    subState.subscription.status === "trialing" &&
    !!subState.subscription.trialEndsAt;
  const trialDaysLeft = showTrial
    ? daysFromNow(subState.subscription.trialEndsAt)
    : 0;

  const showOverview =
    !!institution.onboardingCompletedAt && totalActiveBranches > 0;

  // Quick action targets — branch-scoped links need a default branch ID.
  // We use the head office if present, otherwise the first active branch.
  const headOfficeForActions =
    branchRows.find((b) => b.isHeadOffice && b.isActive) ??
    branchRows.find((b) => b.isActive);
  const defaultBranchId = headOfficeForActions?.id ?? null;

  const ownerActions = [
    ...(defaultBranchId
      ? [
          {
            href: `/b/${defaultBranchId}/students/new`,
            title: "Add student",
            subtitle: "Enrol a new student",
            icon: <UserPlus className="size-4" />,
          },
          {
            href: `/b/${defaultBranchId}/fees/generate`,
            title: "Generate vouchers",
            subtitle: "Bulk fee billing",
            icon: <Receipt className="size-4" />,
          },
          {
            href: `/b/${defaultBranchId}/fees`,
            title: "Record payment",
            subtitle: "Mark a voucher paid",
            icon: <Wallet className="size-4" />,
          },
          {
            href: `/b/${defaultBranchId}/reports`,
            title: "View reports",
            subtitle: "Collection & attendance",
            icon: <BarChart3 className="size-4" />,
          },
        ]
      : []),
    {
      href: "/dashboard/announcements",
      title: "Send announcement",
      subtitle: "Notify your team",
      icon: <Megaphone className="size-4" />,
    },
    {
      href: "/settings/branches/new",
      title: "Add branch",
      subtitle: "Open a new location",
      icon: <GitBranchPlus className="size-4" />,
    },
  ];

  return (
    <div className="grid gap-6">
      <WelcomeStrip
        firstName={firstName(user.name)}
        institutionName={institution.name}
        branchLabel={`${totalActiveBranches} ${totalActiveBranches === 1 ? "branch" : "branches"}`}
      />

      <OnboardingChecklist items={checklist} />

      {showTrial && trialDaysLeft > 0 && (
        <TrialCountdown daysLeft={trialDaysLeft} totalDays={14} />
      )}

      {showOverview ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="grid min-w-0 gap-6">
            <OwnerPrimaryStat />
            <OwnerAlertPair defaultBranchId={defaultBranchId} />
            <QuickActionsGrid
              title="Quick actions"
              subtitle="Common tasks at your fingertips."
              actions={ownerActions}
            />
            <InstitutionOverview />
          </div>
          <div className="grid gap-6">
            <OwnerSpotlight activeBranches={totalActiveBranches} />
            <ActivityWidget items={activity} />
          </div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <QuickActionsGrid
            title="Quick actions"
            subtitle="Common tasks at your fingertips."
            actions={ownerActions}
          />
          <ActivityWidget items={activity} />
        </div>
      )}
    </div>
  );
}
