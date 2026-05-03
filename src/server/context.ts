// Per-request tRPC context. Pulls session from Better-Auth and resolves the
// current tenant from headers set by src/proxy.ts. Membership is the
// (institution × user) row that authorises the user to act inside this tenant.
//
// Two resolution paths run in order:
//   1. Host-based — production. <slug>.knewtons.pk → x-tenant-slug;
//      verified custom domain → x-tenant-host.
//   2. Membership-based fallback — localhost dev (no subdomain) and the
//      post-login app shell at app.knewtons.pk (host has no tenant
//      attached). If the user is signed in we fall back to their first
//      active membership's institution. Same convention used by the
//      (app) layout + the default-landing helper, so a tRPC call from
//      /settings/* or /b/<branchId>/* on localhost resolves the same
//      tenant the page-level UI is rendering against.
import { headers } from "next/headers";
import { eq, and, asc } from "drizzle-orm";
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
  let currentMembership: typeof memberships.$inferSelect | null = null;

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

  // Membership-based fallback. Triggered when the host carried no tenant
  // (localhost / app-shell). Pulls the institution row alongside the
  // membership in a single query so the downstream membership lookup
  // can be skipped.
  if (!currentInstitution && session?.user) {
    const [row] = await db
      .select({ membership: memberships, institution: institutions })
      .from(memberships)
      .innerJoin(institutions, eq(memberships.institutionId, institutions.id))
      .where(
        and(
          eq(memberships.userId, session.user.id),
          eq(memberships.isActive, true),
        ),
      )
      .orderBy(asc(memberships.createdAt))
      .limit(1);
    if (row) {
      currentInstitution = row.institution;
      currentMembership = row.membership;
    }
  }

  // Membership lookup for the host-based path (the fallback above already
  // populates currentMembership in one shot).
  if (session?.user && currentInstitution && !currentMembership) {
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
  }

  let currentBranch: typeof branches.$inferSelect | null = null;
  if (currentMembership?.branchId) {
    const [b] = await db
      .select()
      .from(branches)
      .where(eq(branches.id, currentMembership.branchId))
      .limit(1);
    currentBranch = b ?? null;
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
