// Owner dashboard. Server component — fetches everything in parallel and
// hands the rendered sections to the client islands that need motion. The
// branch query param scopes a few of the metrics; modules that haven't
// shipped yet show 0 so we don't pretend the platform has data it doesn't.
import { headers } from "next/headers";
import { eq, and, asc, count, isNotNull } from "drizzle-orm";
import { formatDistanceToNow } from "date-fns";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { institutions } from "@/db/schema/institutions";
import { memberships } from "@/db/schema/memberships";
import { branches } from "@/db/schema/branches";
import { academicYears } from "@/db/schema/academics";
import { getSubscriptionState } from "@/lib/subscription";
import { WelcomeStrip } from "@/components/owner/dashboard/welcome-strip";
import {
  OnboardingChecklist,
  type ChecklistItem,
} from "@/components/owner/dashboard/onboarding-checklist";
import { TrialCountdown } from "@/components/owner/dashboard/trial-countdown";
import { OwnerMetricCard } from "@/components/owner/dashboard/metric-card";
import { QuickActions } from "@/components/owner/dashboard/quick-actions";
import {
  ActivityWidget,
  type ActivityItem,
} from "@/components/owner/dashboard/activity-widget";

const ALL_BRANCHES = "all" as const;

function firstName(name: string | null | undefined): string {
  if (!name) return "there";
  return name.split(/\s+/)[0] ?? name;
}

function daysFromNow(target: Date | null | undefined): number {
  if (!target) return 0;
  const ms = target.getTime() - Date.now();
  return Math.max(0, Math.ceil(ms / (1000 * 60 * 60 * 24)));
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ branch?: string }>;
}) {
  const sp = await searchParams;
  const branchParam = sp.branch ?? ALL_BRANCHES;

  // The (app) layout already verified session + membership + onboarding +
  // subscription. We re-resolve here because the dashboard needs the full
  // institution row + the membership for greeting context.
  const session = await auth.api.getSession({ headers: await headers() });
  const user = session!.user;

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
  if (!membership) {
    // Defensive — the layout should have caught this, but if we somehow
    // got here without a membership we render nothing rather than crash.
    return null;
  }

  const [institution] = await db
    .select()
    .from(institutions)
    .where(eq(institutions.id, membership.institutionId))
    .limit(1);
  if (!institution) return null;

  // Gather every read in parallel — none of them depend on each other.
  const [
    branchRows,
    activeStaffRow,
    activeBranchesRow,
    pendingInvitesRow,
    yearRows,
    subState,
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
      .from(memberships)
      .where(
        and(
          eq(memberships.institutionId, institution.id),
          eq(memberships.isActive, true),
          // "Active staff" excludes pending invites (acceptedAt = null).
          // The owner row is grandfathered in (acceptedAt may be null
          // because they never went through invite flow); we count them
          // by ORing on role='owner' below via a separate query.
          isNotNull(memberships.acceptedAt),
        ),
      ),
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
  ]);

  // Owners typically pre-date the invite flow → acceptedAt is null. Add
  // them on top of the strict "accepted" count so the displayed number
  // doesn't stay at 0 forever for solo owners.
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

  const totalActiveStaff = Number(activeStaffRow[0].n) + Number(ownerCount);
  const totalActiveBranches = Number(activeBranchesRow[0].n);
  const totalActiveMemberships = Number(pendingInvitesRow[0].n);
  // True if at least one non-owner active membership exists — what the
  // checklist treats as "team invited".
  const teamInvited = totalActiveMemberships > Number(ownerCount);

  const academicYear = yearRows[0] ?? null;

  // Branch-scoped active branches stat: the metric card currently shows
  // total across institution; when filtered we narrow to 1 (the chosen
  // branch) — this is just label honesty, not a real data filter.
  const branchScopeLabel =
    branchParam === ALL_BRANCHES
      ? `across ${totalActiveBranches} ${totalActiveBranches === 1 ? "branch" : "branches"}`
      : "in this branch";

  const checklist: ChecklistItem[] = [
    { label: "Institution details set", done: !!institution.institutionType },
    { label: "Head office added", done: branchRows.some((b) => b.isHeadOffice) },
    {
      label: "Add additional branches",
      done: branchRows.filter((b) => b.isActive).length > 1,
      href: "/settings",
    },
    { label: "Add students", done: false, href: "/people" },
    { label: "Set up fee structure", done: false, href: "/fees" },
    { label: "Invite team members", done: teamInvited, href: "/settings" },
    { label: "Academic year configured", done: !!academicYear },
  ];

  const activeBranchOptions = branchRows.filter((b) => b.isActive);
  const branchLabel =
    branchParam === ALL_BRANCHES
      ? "All branches"
      : activeBranchOptions.find((b) => b.id === branchParam)?.name ?? "All branches";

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

  return (
    <div className="grid gap-6">
      <WelcomeStrip
        firstName={firstName(user.name)}
        institutionName={institution.name}
        branchLabel={branchLabel}
      />

      <OnboardingChecklist items={checklist} />

      {showTrial && trialDaysLeft > 0 && (
        <TrialCountdown daysLeft={trialDaysLeft} totalDays={14} />
      )}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <OwnerMetricCard
          index={0}
          label="Total students"
          value={0}
          subtitle={branchScopeLabel}
          series={[0, 0, 0, 0, 0, 0, 0]}
        />
        <OwnerMetricCard
          index={1}
          label="Today's collection"
          value={"Rs 0"}
          subtitle="PKR · today"
          series={[0, 0, 0, 0, 0, 0, 0]}
        />
        <OwnerMetricCard
          index={2}
          label="Active staff"
          value={totalActiveStaff}
          subtitle="members + owners"
          series={[0, 0, 0, 0, 0, 0, totalActiveStaff]}
        />
        <OwnerMetricCard
          index={3}
          label="Pending vouchers"
          value={0}
          subtitle="awaiting payment"
          series={[0, 0, 0, 0, 0, 0, 0]}
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <QuickActions />
        <ActivityWidget items={activity} />
      </div>
    </div>
  );
}
