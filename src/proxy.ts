// Next.js 16: proxy.ts (formerly middleware.ts). Runs on the Node.js runtime by
// default. We still do not hit the DB here for tenant resolution — the host
// hint is enough; the tRPC context materialises the institution row.
//
// For /admin/* we add a coarse session check: bounce unauthenticated users to
// /sign-in immediately. The full DB-backed `is_platform_admin` enforcement
// happens in src/app/(admin)/layout.tsx and again in platformAdminProcedure
// (defense in depth — the proxy alone is not the gate).
import { NextResponse, type NextRequest } from "next/server";
import { parseHost } from "@/lib/tenant";

const ADMIN_PATH_RE = /^\/admin(?:\/|$)/;

export function proxy(request: NextRequest) {
  const handle = parseHost(request.headers.get("host"));

  const headers = new Headers(request.headers);
  headers.set("x-tenant-kind", handle.kind);
  if (handle.kind === "subdomain") headers.set("x-tenant-slug", handle.slug);
  if (handle.kind === "custom-domain") headers.set("x-tenant-host", handle.host);

  if (ADMIN_PATH_RE.test(request.nextUrl.pathname)) {
    // Better-Auth sets a session cookie named `better-auth.session_token` (or
    // `__Secure-better-auth.session_token` over HTTPS). Absence is a hard
    // signal the user is not signed in — kick to /sign-in. We do *not* trust
    // mere presence as proof of admin; the layout re-validates.
    const hasSessionCookie =
      request.cookies.has("better-auth.session_token") ||
      request.cookies.has("__Secure-better-auth.session_token");
    if (!hasSessionCookie) {
      const url = new URL("/sign-in", request.url);
      url.searchParams.set("next", request.nextUrl.pathname);
      return NextResponse.redirect(url);
    }
  }

  return NextResponse.next({ request: { headers } });
}

export const config = {
  // Skip Next internals + static assets.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)"],
};
