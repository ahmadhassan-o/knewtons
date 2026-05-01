// Authenticated, tenant-scoped shell. Anything under (app) requires a session.
// Tenant resolution happens in the tRPC context (driven by the host header set
// in src/proxy.ts); this layout only enforces the session boundary.
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) redirect("/sign-in");

  return <div className="flex flex-1 flex-col">{children}</div>;
}
