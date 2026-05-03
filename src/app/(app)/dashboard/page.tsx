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
import { eq, and, asc, count, isNotNull, sql } from "drizzle-orm";
import { formatDistanceToNow } from "date-fns";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { institutions } from "@/db/schema/institutions";
import { memberships } from "@/db/schema/memberships";
import { branches } from "@/db/schema/branches";
import { academicYears } from "@/db/schema/academics";
import { classes } from "@/db/schema/classes";
import { getSubscriptionState } from "@/lib/subscription";
import { WelcomeStrip } from "@/components/owner/dashboard/welcome-strip";
import {
  OnboardingChecklist,
  type ChecklistItem,
} from "@/components/owner/dashboard/onboarding-checklist";
import { TrialCountdown } from "@/components/owner/dashboard/trial-countdown";
import { OwnerMetricCard } from "@/components/owner/dashboard/metric-card";
import {
  BranchPerformance,
  type BranchPerf,
} from "@/components/owner/dashboard/branch-performance";
import {
  ActivityWidget,
  type ActivityItem,
} from "@/components/owner/dashboard/activity-widget";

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

  // Gather every read in parallel — none of them depend on each other.
  const [
    branchRows,
    activeStaffRow,
    activeBranchesRow,
    pendingInvitesRow,
    yearRows,
    subState,
    staffPerBranch,
    classesPerBranch,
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
      .from(memberships)
      .where(
        and(
          eq(memberships.institutionId, institution.id),
          eq(memberships.isActive, true),
          // "Active staff" excludes pending invites (acceptedAt = null).
          // The owner row is grandfathered in via the separate ownerCount
          // query below.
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
    db
      .select({
        branchId: memberships.branchId,
        n: sql<number>`count(*)::int`.as("n"),
      })
      .from(memberships)
      .where(
        and(
          eq(memberships.institutionId, institution.id),
          eq(memberships.isActive, true),
        ),
      )
      .groupBy(memberships.branchId),
    db
      .select({
        branchId: classes.branchId,
        n: sql<number>`count(*)::int`.as("n"),
      })
      .from(classes)
      .where(eq(classes.isActive, true))
      .groupBy(classes.branchId),
    db.select({ n: count() }).from(classes).where(eq(classes.isActive, true)),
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
  const totalActiveClasses = Number(classCountTotalRow[0]?.n ?? 0);

  const staffByBranch = new Map<string, number>();
  for (const row of staffPerBranch) {
    if (row.branchId) staffByBranch.set(row.branchId, Number(row.n));
  }
  const classesByBranch = new Map<string, number>();
  for (const row of classesPerBranch) {
    if (row.branchId) classesByBranch.set(row.branchId, Number(row.n));
  }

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

  const branchPerf: BranchPerf[] = branchRows
    .filter((b) => b.isActive)
    .sort(
      (a, b) =>
        Number(b.isHeadOffice) - Number(a.isHeadOffice) || a.name.localeCompare(b.name),
    )
    .map((b) => ({
      id: b.id,
      name: b.name,
      code: b.code,
      isHeadOffice: b.isHeadOffice,
      staffCount: staffByBranch.get(b.id) ?? 0,
      classCount: classesByBranch.get(b.id) ?? 0,
      // Real student count drops in when the People module ships.
      studentCount: 0,
    }));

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

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <OwnerMetricCard
          index={0}
          label="Total students"
          value={0}
          subtitle={`across ${totalActiveBranches} ${totalActiveBranches === 1 ? "branch" : "branches"}`}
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
          label="Active branches"
          value={totalActiveBranches}
          subtitle={
            totalActiveBranches === 1 ? "head office only" : "across institution"
          }
          series={[0, 0, 0, 0, 0, 0, totalActiveBranches]}
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <BranchPerformance branches={branchPerf} />
        <ActivityWidget items={activity} />
      </div>
    </div>
  );
}
