// Settings shell layout. The (app) layout already enforced session +
// onboarding + subscription. This layer adds the horizontal tab nav and
// filters the visible tabs by the user's role permissions, so accountants
// (no manage_team) don't see a "Team" tab they can't open.
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { eq, and, asc } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { memberships } from "@/db/schema/memberships";
import { hasPermission, type Role } from "@/lib/permissions";
import { SettingsTabs, type SettingsTab } from "@/components/owner/settings/settings-tabs";

export default async function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth.api.getSession({ headers: await headers() });
  // The (app) layout already redirects unauthenticated users; this is a
  // belt-and-braces check so a typo above doesn't silently leak settings
  // pages.
  if (!session?.user) redirect("/sign-in");

  const [membership] = await db
    .select({ role: memberships.role })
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
  const role = membership.role as Role;

  const tabs: SettingsTab[] = [
    { href: "/settings", label: "Overview" },
    ...(hasPermission(role, "manage_institution")
      ? [{ href: "/settings/institution", label: "Institution" }]
      : []),
    ...(hasPermission(role, "manage_institution")
      ? [{ href: "/settings/branding", label: "Branding" }]
      : []),
    ...(hasPermission(role, "manage_branches")
      ? [{ href: "/settings/branches", label: "Branches" }]
      : []),
    ...(hasPermission(role, "manage_team")
      ? [{ href: "/settings/team", label: "Team" }]
      : []),
    ...(hasPermission(role, "manage_subscription")
      ? [{ href: "/settings/subscription", label: "Subscription" }]
      : []),
    { href: "/settings/profile", label: "Profile" },
  ];

  return (
    <div className="mx-auto w-full max-w-5xl">
      <SettingsTabs tabs={tabs} />
      <div className="mt-6 md:mt-8">{children}</div>
    </div>
  );
}
