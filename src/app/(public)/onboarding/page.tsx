// Owner onboarding wizard. Server component does the auth + completed-bypass
// check; the actual seven-step wizard is a client component (forms +
// motion). This route is exempt from the (app) layout's gates because the
// user reaches it before they have a usable membership.
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { eq, and, asc } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { memberships } from "@/db/schema/memberships";
import { institutions } from "@/db/schema/institutions";
import { OnboardingWizard } from "@/components/onboarding/wizard";

export default async function OnboardingPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    redirect("/sign-in?next=/onboarding");
  }

  // If the owner already finished the wizard, send them on to the dashboard
  // — the layout there enforces the subscription gate, but a completed
  // tenant is by definition trialing/active, so they pass through.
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

  if (membership) {
    const [inst] = await db
      .select({ onboardingCompletedAt: institutions.onboardingCompletedAt })
      .from(institutions)
      .where(eq(institutions.id, membership.institutionId))
      .limit(1);
    if (inst?.onboardingCompletedAt) redirect("/dashboard");
  }

  return <OnboardingWizard userName={session.user.name} />;
}
