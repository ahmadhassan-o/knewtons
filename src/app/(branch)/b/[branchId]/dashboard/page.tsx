// Branch dashboard. The branch layout already verified session, branch
// existence, access, and subscription — so we re-fetch only the data we
// need to render: branch row, staff count, subscription state for the
// trial banner, and the active class count to drive the setup checklist.
//
// Operational metrics (students, today's collection, pending vouchers)
// are placeholders today — the People / Fees modules haven't shipped, so
// we render zeros rather than fake data.
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { eq, and, asc, count, or, isNull, sql } from "drizzle-orm";
import { formatDistanceToNow } from "date-fns";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { institutions } from "@/db/schema/institutions";
import { branches } from "@/db/schema/branches";
import { memberships } from "@/db/schema/memberships";
import { classes } from "@/db/schema/classes";
import { users } from "@/db/schema/auth";
import { getSubscriptionState } from "@/lib/subscription";
import {
  UserPlus,
  Receipt,
  CalendarCheck,
  MessageSquare,
  BarChart3,
  GraduationCap,
  Wallet,
  Users as StaffIcon,
  FileText,
} from "lucide-react";
import { WelcomeStrip } from "@/components/owner/dashboard/welcome-strip";
import {
  OnboardingChecklist,
  type ChecklistItem,
} from "@/components/owner/dashboard/onboarding-checklist";
import { TrialCountdown } from "@/components/owner/dashboard/trial-countdown";
import {
  ActivityWidget,
  type ActivityItem,
} from "@/components/owner/dashboard/activity-widget";
import { BranchSpotlight } from "@/components/branch/dashboard/branch-spotlight";
import { StatCard } from "@/components/ui/stat-card";
import { QuickActionsGrid } from "@/components/ui/quick-actions-grid";
import { PrimaryStatCard } from "@/components/ui/primary-stat-card";
import { AlertCard } from "@/components/ui/alert-card";
import { AlertTriangle, Calendar } from "lucide-react";

function firstName(name: string | null | undefined): string {
  if (!name) return "there";
  return name.split(/\s+/)[0] ?? name;
}

function daysFromNow(target: Date | null | undefined): number {
  if (!target) return 0;
  const ms = target.getTime() - Date.now();
  return Math.max(0, Math.ceil(ms / (1000 * 60 * 60 * 24)));
}

export default async function BranchDashboardPage({
  params,
}: {
  params: Promise<{ branchId: string }>;
}) {
  const { branchId } = await params;

  const session = await auth.api.getSession({ headers: await headers() });
  // Defensive — the layout already redirected if no session, but the
  // page is also rendered during typegen / build probing, so be safe.
  if (!session?.user) redirect("/sign-in");

  const [branch] = await db
    .select()
    .from(branches)
    .where(eq(branches.id, branchId))
    .limit(1);
  if (!branch) redirect("/dashboard?error=branch_not_found");

  const [institution] = await db
    .select()
    .from(institutions)
    .where(eq(institutions.id, branch.institutionId))
    .limit(1);
  if (!institution) redirect("/dashboard?error=branch_not_found");

  // All reads in parallel.
  const [
    branchScopedStaffRow,
    instWideStaffRow,
    classCountRow,
    headUserRow,
    subState,
  ] = await Promise.all([
    db
      .select({ n: count() })
      .from(memberships)
      .where(
        and(
          eq(memberships.institutionId, institution.id),
          eq(memberships.branchId, branchId),
          eq(memberships.isActive, true),
        ),
      ),
    db
      .select({
        n: sql<number>`count(*) filter (where ${memberships.role} in ('owner','hr'))::int`.as(
          "n",
        ),
      })
      .from(memberships)
      .where(
        and(
          eq(memberships.institutionId, institution.id),
          eq(memberships.isActive, true),
          isNull(memberships.branchId),
        ),
      ),
    db
      .select({ n: count() })
      .from(classes)
      .where(and(eq(classes.branchId, branchId), eq(classes.isActive, true))),
    branch.headUserId
      ? db
          .select({ id: users.id, name: users.name })
          .from(users)
          .where(eq(users.id, branch.headUserId))
          .limit(1)
      : Promise.resolve([] as { id: string; name: string }[]),
    getSubscriptionState(db, institution.id),
  ]);

  const branchStaff = Number(branchScopedStaffRow[0]?.n ?? 0);
  const instOwnersHr = Number(instWideStaffRow[0]?.n ?? 0);
  const totalActiveStaff = branchStaff + instOwnersHr;
  const branchClassCount = Number(classCountRow[0]?.n ?? 0);

  // We treat the act of being able to mark attendance as a once-only
  // setup; for now it's a placeholder — flips when the Attendance module
  // lands and there's a real configuration row to check.
  const checklist: ChecklistItem[] = [
    {
      label: "Set up classes for this branch",
      done: branchClassCount > 0,
      href: `/b/${branchId}/settings/classes`,
    },
    { label: "Add students", done: false, href: `/b/${branchId}/students` },
    { label: "Set up fee structure", done: false, href: `/b/${branchId}/fees` },
    {
      label: "Configure attendance",
      done: false,
      href: `/b/${branchId}/attendance`,
    },
  ];

  const showTrial =
    subState.kind === "usable" &&
    subState.subscription.status === "trialing" &&
    !!subState.subscription.trialEndsAt;
  const trialDaysLeft = showTrial
    ? daysFromNow(subState.subscription.trialEndsAt)
    : 0;

  // Recent branch activity. Real activity logging lands later — for now
  // we seed from data we already have so the panel doesn't read empty.
  const activity: ActivityItem[] = [];
  if (branch.createdAt) {
    activity.push({
      kind: "branch",
      message: `${branch.name} created`,
      time: formatDistanceToNow(branch.createdAt, { addSuffix: true }),
    });
  }
  if (headUserRow[0]) {
    activity.push({
      kind: "team",
      message: `${headUserRow[0].name} assigned as branch head`,
      time: "recently",
    });
  }
  activity.push({
    kind: "wait",
    message: "Awaiting your first students",
    time: "—",
  });

  const branchActions = [
    {
      href: `/b/${branchId}/students/new`,
      title: "Add student",
      subtitle: "Enrol a new student",
      icon: <UserPlus className="size-4" />,
    },
    {
      href: `/b/${branchId}/fees/generate`,
      title: "Generate vouchers",
      subtitle: "Bulk fee billing",
      icon: <Receipt className="size-4" />,
    },
    {
      href: `/b/${branchId}/attendance`,
      title: "Mark attendance",
      subtitle: "Class register",
      icon: <CalendarCheck className="size-4" />,
    },
    {
      href: `/b/${branchId}/communications`,
      title: "Send reminders",
      subtitle: "WhatsApp / SMS",
      icon: <MessageSquare className="size-4" />,
    },
    {
      href: `/b/${branchId}/reports`,
      title: "View reports",
      subtitle: "Collection & attendance",
      icon: <BarChart3 className="size-4" />,
    },
    {
      href: `/b/${branchId}/exams`,
      title: "Open exams",
      subtitle: "Marks & result cards",
      icon: <GraduationCap className="size-4" />,
    },
  ];

  return (
    <div className="grid gap-6">
      <WelcomeStrip
        firstName={firstName(session.user.name)}
        institutionName={institution.name}
        branchLabel={branch.name}
      />

      <OnboardingChecklist items={checklist} />

      {showTrial && trialDaysLeft > 0 && (
        <TrialCountdown daysLeft={trialDaysLeft} totalDays={14} />
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid min-w-0 gap-6">
          <PrimaryStatCard
            eyebrow={`${branch.name} · today`}
            icon={<Wallet className="size-3.5" />}
            value="Rs 0"
            comparison={`${totalActiveStaff} active staff · ${branchClassCount} ${branchClassCount === 1 ? "class" : "classes"} configured — collection data lands with the fees module.`}
            series={[0, 0, 0, 0, 0, 0, 0]}
          />

          <div className="grid gap-4 md:grid-cols-2">
            <AlertCard
              tone="warning"
              icon={<AlertTriangle className="size-4" />}
              title="Overdue fees"
              description="Top defaulters surface here once the fees module starts recording vouchers."
              ctaLabel="Open fees"
              ctaHref={`/b/${branchId}/fees`}
            />
            <AlertCard
              tone="info"
              icon={<Calendar className="size-4" />}
              title="Upcoming exams"
              description="Exam-window reminders surface here once exams are scheduled."
              ctaLabel="Open exams"
              ctaHref={`/b/${branchId}/exams`}
            />
          </div>

          <QuickActionsGrid
            title="Quick actions"
            subtitle="Common tasks at your fingertips."
            actions={branchActions}
          />

          <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              index={0}
              icon={<GraduationCap className="size-3.5" />}
              label="Students"
              value={0}
              subtitle="enrolled in this branch"
              series={[0, 0, 0, 0, 0, 0, 0]}
            />
            <StatCard
              index={1}
              icon={<Wallet className="size-3.5" />}
              label="Today's collection"
              value="Rs 0"
              subtitle="PKR · today"
              series={[0, 0, 0, 0, 0, 0, 0]}
            />
            <StatCard
              index={2}
              icon={<StaffIcon className="size-3.5" />}
              label="Active staff"
              value={totalActiveStaff}
              subtitle="branch + institution"
              series={[0, 0, 0, 0, 0, 0, totalActiveStaff]}
            />
            <StatCard
              index={3}
              icon={<FileText className="size-3.5" />}
              label="Pending vouchers"
              value={0}
              subtitle="awaiting payment"
              series={[0, 0, 0, 0, 0, 0, 0]}
            />
          </section>
        </div>

        <div className="grid gap-6">
          <BranchSpotlight
            branchName={branch.name}
            totalActiveStaff={totalActiveStaff}
            branchClassCount={branchClassCount}
            totalStudents={0}
            thisMonthCollectionLabel="Rs 0"
          />
          <ActivityWidget items={activity} />
        </div>
      </div>
    </div>
  );
}
