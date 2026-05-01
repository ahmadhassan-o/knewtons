// Next.js 16 renamed `middleware.ts` to `proxy.ts`. Same edge-runtime semantics.
// We do *not* hit the DB here — proxy runs on the edge and parsing the host is
// enough to forward a hint to downstream Node-runtime handlers (tRPC, RSC).
// The actual institution row is resolved in the tRPC context.
import { NextResponse, type NextRequest } from "next/server";
import { parseHost } from "@/lib/tenant";

export function proxy(request: NextRequest) {
  const handle = parseHost(request.headers.get("host"));

  const headers = new Headers(request.headers);
  headers.set("x-tenant-kind", handle.kind);
  if (handle.kind === "subdomain") headers.set("x-tenant-slug", handle.slug);
  if (handle.kind === "custom-domain") headers.set("x-tenant-host", handle.host);

  return NextResponse.next({ request: { headers } });
}

export const config = {
  // Skip Next internals + static assets.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)"],
};
