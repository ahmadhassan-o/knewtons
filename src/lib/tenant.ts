// Resolve a Host header into a tenant slug or custom-domain lookup.
// Three host shapes are recognised:
//   1. <slug>.knewtons.pk        → subdomain tenant
//   2. school.example.com         → custom domain (verified institutions only)
//   3. knewtons.pk / www / app    → marketing or post-login app shell, no tenant
import type { db as DB } from "@/db";
import { institutions } from "@/db/schema/institutions";
import { eq } from "drizzle-orm";
import { env } from "@/env";

export type TenantHandle =
  | { kind: "marketing" }
  | { kind: "app-shell" }
  | { kind: "subdomain"; slug: string }
  | { kind: "custom-domain"; host: string };

const RESERVED_SUBDOMAINS = new Set(["www", "app", "api", "admin"]);

/**
 * Pure host-string parser. Does not touch the DB; the proxy uses this to set
 * cheap headers, and the tRPC context uses {@link resolveTenantFromHandle}
 * to materialise the institution row.
 */
export function parseHost(host: string | null | undefined): TenantHandle {
  if (!host) return { kind: "marketing" };

  // Strip port (e.g. localhost:3000 → localhost).
  const bare = host.split(":")[0]?.toLowerCase() ?? "";
  const root = env.ROOT_DOMAIN.toLowerCase();

  // Marketing site.
  if (bare === root || bare === `www.${root}`) return { kind: "marketing" };

  // App shell — tenant resolved post-login from session/membership, not host.
  if (bare === `app.${root}`) return { kind: "app-shell" };

  // <slug>.knewtons.pk
  if (bare.endsWith(`.${root}`)) {
    const slug = bare.slice(0, -(root.length + 1));
    if (!slug || RESERVED_SUBDOMAINS.has(slug)) return { kind: "marketing" };
    return { kind: "subdomain", slug };
  }

  // localhost / 127.0.0.1 / dev IPs → treat as marketing in dev.
  if (bare === "localhost" || bare === "127.0.0.1") return { kind: "marketing" };

  // Anything else: assume custom domain. The DB lookup below decides whether
  // it's a verified tenant.
  return { kind: "custom-domain", host: bare };
}

/**
 * DB-side resolution. Returns the institution row or null.
 */
export async function resolveTenantFromHandle(
  database: typeof DB,
  handle: TenantHandle,
) {
  if (handle.kind === "marketing" || handle.kind === "app-shell") return null;

  if (handle.kind === "subdomain") {
    const [row] = await database
      .select()
      .from(institutions)
      .where(eq(institutions.slug, handle.slug))
      .limit(1);
    return row ?? null;
  }

  // custom-domain: only resolve if customDomainVerifiedAt is set.
  const [row] = await database
    .select()
    .from(institutions)
    .where(eq(institutions.customDomain, handle.host))
    .limit(1);
  if (!row || !row.customDomainVerifiedAt) return null;
  return row;
}
