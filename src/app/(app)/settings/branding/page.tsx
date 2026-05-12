// Owner-only branding page. Combines logo upload + primary/accent
// colour pickers into one panel that persists via the atomic
// institution.updateBranding tRPC procedure. The legacy per-field
// forms under /settings/institution still work — this page is the
// dedicated home for branding now.
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { eq, and, asc } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { institutions } from "@/db/schema/institutions";
import { memberships } from "@/db/schema/memberships";
import { hasPermission, type Role } from "@/lib/permissions";
import { BrandingPanel } from "@/components/owner/settings/branding-panel";

export default async function BrandingSettingsPage() {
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
  if (!hasPermission(membership.role as Role, "manage_institution")) {
    redirect("/dashboard");
  }

  const [institution] = await db
    .select()
    .from(institutions)
    .where(eq(institutions.id, membership.institutionId))
    .limit(1);
  if (!institution) redirect("/onboarding");

  return (
    <div>
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
          Branding
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Upload your institution logo and pick the colours that drive the
          shell, vouchers, and parent-facing surfaces.
        </p>
      </header>

      <div className="mt-6">
        <BrandingPanel
          institutionId={institution.id}
          institutionName={institution.name}
          initialPrimary={institution.primaryColorOverride}
          initialAccent={institution.accentColorOverride}
          initialLogoUrl={institution.logoUrl}
        />
      </div>
    </div>
  );
}
