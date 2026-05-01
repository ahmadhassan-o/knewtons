// Authenticated, tenant-scoped shell. Anything under (app) requires a session.
// Tenant resolution happens in the tRPC context (driven by the host header set
// in src/proxy.ts); this layout only enforces the session boundary plus the
// impersonation banner: when a platform admin is "viewing as" a tenant, the
// session row's impersonation columns are populated and we surface a fixed
// amber banner with an Exit button.
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { sessions } from "@/db/schema/auth";
import { institutions } from "@/db/schema/institutions";
import { ImpersonationBanner } from "@/components/admin/impersonation-banner";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) redirect("/sign-in");

  // Read impersonation metadata directly from the session row — Better-Auth
  // doesn't surface our custom columns through getSession.
  const [row] = await db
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
    row?.impersonatedInstitutionId &&
    row.impersonationExpiresAt &&
    row.impersonationExpiresAt.getTime() > Date.now()
  ) {
    const [inst] = await db
      .select({ id: institutions.id, name: institutions.name })
      .from(institutions)
      .where(eq(institutions.id, row.impersonatedInstitutionId))
      .limit(1);
    if (inst) impersonation = { institutionId: inst.id, institutionName: inst.name };
  }

  return (
    <div className="flex flex-1 flex-col">
      {impersonation && <ImpersonationBanner institutionId={impersonation.institutionId} institutionName={impersonation.institutionName} />}
      {children}
    </div>
  );
}
