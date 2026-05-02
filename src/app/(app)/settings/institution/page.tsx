// Institution settings page. Server fetches the institution row + role
// for the gate; the four sub-section forms are client islands so each one
// owns its own dirty / submit / toast state independently.
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { eq, and, asc } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { institutions } from "@/db/schema/institutions";
import { memberships } from "@/db/schema/memberships";
import { hasPermission, type Role } from "@/lib/permissions";
import { LogoUploader } from "@/components/owner/settings/logo-uploader";
import { BasicInfoForm } from "@/components/owner/settings/basic-info-form";
import { BrandingForm } from "@/components/owner/settings/branding-form";
import { CustomDomainForm } from "@/components/owner/settings/custom-domain-form";

export default async function InstitutionSettingsPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) redirect("/sign-in");

  const [membership] = await db
    .select({ role: memberships.role, institutionId: memberships.institutionId })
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
          Institution settings
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage your institution's identity and branding.
        </p>
      </header>

      <div className="mt-6 grid gap-5">
        <LogoUploader
          institutionId={institution.id}
          institutionName={institution.name}
          initialLogoUrl={institution.logoUrl}
        />
        <BasicInfoForm
          initial={{
            name: institution.name,
            slug: institution.slug,
            institutionType: institution.institutionType,
            city: institution.city,
            contactEmail: institution.contactEmail,
            contactPhone: institution.contactPhone,
          }}
        />
        <BrandingForm initialColor={institution.primaryColorOverride} />
        <CustomDomainForm
          initialDomain={institution.customDomain}
          initialVerifiedAt={institution.customDomainVerifiedAt}
        />
      </div>
    </div>
  );
}
