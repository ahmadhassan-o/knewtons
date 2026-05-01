// Per-request tRPC context. Pulls session from Better-Auth and resolves the
// current tenant from headers set by src/proxy.ts. Membership is the
// (institution × user) row that authorises the user to act inside this tenant.
import { headers } from "next/headers";
import { eq, and } from "drizzle-orm";
import { db } from "@/db";
import { auth } from "@/lib/auth";
import { institutions } from "@/db/schema/institutions";
import { branches } from "@/db/schema/branches";
import { memberships } from "@/db/schema/memberships";

export async function createContext() {
  const reqHeaders = await headers();
  const session = await auth.api.getSession({ headers: reqHeaders });

  const tenantSlug = reqHeaders.get("x-tenant-slug");
  const tenantHost = reqHeaders.get("x-tenant-host");

  let currentInstitution: typeof institutions.$inferSelect | null = null;

  if (tenantSlug) {
    const [row] = await db
      .select()
      .from(institutions)
      .where(eq(institutions.slug, tenantSlug))
      .limit(1);
    currentInstitution = row ?? null;
  } else if (tenantHost) {
    const [row] = await db
      .select()
      .from(institutions)
      .where(eq(institutions.customDomain, tenantHost))
      .limit(1);
    currentInstitution = row && row.customDomainVerifiedAt ? row : null;
  }

  let currentMembership: typeof memberships.$inferSelect | null = null;
  let currentBranch: typeof branches.$inferSelect | null = null;

  if (session?.user && currentInstitution) {
    const [m] = await db
      .select()
      .from(memberships)
      .where(
        and(
          eq(memberships.userId, session.user.id),
          eq(memberships.institutionId, currentInstitution.id),
          eq(memberships.isActive, true),
        ),
      )
      .limit(1);
    currentMembership = m ?? null;

    if (currentMembership?.branchId) {
      const [b] = await db
        .select()
        .from(branches)
        .where(eq(branches.id, currentMembership.branchId))
        .limit(1);
      currentBranch = b ?? null;
    }
  }

  return {
    db,
    session,
    user: session?.user ?? null,
    currentInstitution,
    currentBranch,
    currentMembership,
  };
}

export type Context = Awaited<ReturnType<typeof createContext>>;
