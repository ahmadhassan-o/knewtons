// Next.js 16: proxy.ts (formerly middleware.ts). Runs on the Node.js runtime by
// default. We deliberately do NOT hit the DB here — the proxy stays at the
// edge speed budget, and tenant + subscription resolution happens downstream
// (the tRPC context resolves the institution row; the (app) layout enforces
// the subscription state via getSubscriptionState).
//
// The proxy's only job: tag every request with tenant headers and do a cheap
// session-cookie presence check on routes that require auth. Both /admin/*
// and the tenant app surface get the bounce; the layouts re-validate.
import { NextResponse, type NextRequest } from "next/server";
import { parseHost } from "@/lib/tenant";

const ADMIN_PATH_RE = /^\/admin(?:\/|$)/;

// Paths that bypass session enforcement entirely. The marketing landing,
// auth flow, public subscription-state pages, the onboarding placeholder,
// the tRPC API surface (which has its own auth layer), and the contact stub.
const PUBLIC_PATH_RE =
  /^\/(?:sign-in|sign-up|forgot-password|subscription-expired|subscription-cancelled|upgrade-required|onboarding|contact|api)(?:\/|$)/;

function hasSessionCookie(request: NextRequest): boolean {
  return (
    request.cookies.has("better-auth.session_token") ||
    request.cookies.has("__Secure-better-auth.session_token")
  );
}

export function proxy(request: NextRequest) {
  const handle = parseHost(request.headers.get("host"));

  const headers = new Headers(request.headers);
  headers.set("x-tenant-kind", handle.kind);
  if (handle.kind === "subdomain") headers.set("x-tenant-slug", handle.slug);
  if (handle.kind === "custom-domain") headers.set("x-tenant-host", handle.host);

  const path = request.nextUrl.pathname;

  // Marketing landing + public/auth/api routes pass through.
  if (path === "/" || PUBLIC_PATH_RE.test(path)) {
    return NextResponse.next({ request: { headers } });
  }

  // /admin/* and the tenant app surface both require a session cookie.
  // Absence is a hard signal the user is not signed in — kick to /sign-in.
  // Presence is NOT proof of authorisation; the relevant layout re-validates
  // (admin checks is_platform_admin; (app) checks subscription state).
  if (ADMIN_PATH_RE.test(path) || !PUBLIC_PATH_RE.test(path)) {
    if (!hasSessionCookie(request)) {
      const url = new URL("/sign-in", request.url);
      url.searchParams.set("next", path);
      return NextResponse.redirect(url);
    }
  }

  return NextResponse.next({ request: { headers } });
}

export const config = {
  // Skip Next internals + static assets.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)"],
};
