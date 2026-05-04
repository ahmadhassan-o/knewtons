// Platform-admin shell. Anything under /admin is gated here:
//   1. No session    → redirect to /sign-in (proxy.ts already does this; we re-check.)
//   2. Not admin     → redirect to /dashboard?error=forbidden
//   3. Admin         → render shell with sidebar + indigo accents.
// We deliberately re-check in the layout (not just the proxy) because the
// proxy only verifies cookie presence; the column lookup is the real gate.
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { count, eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { users } from "@/db/schema/auth";
import { feedback } from "@/db/schema/feedback";
import { AdminSidebar } from "@/components/admin/sidebar";
import { AdminHeader } from "@/components/admin/header";
import { AdminPageTransition } from "@/components/admin/page-transition";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) redirect("/sign-in?next=/admin");

  const [row] = await db
    .select({ id: users.id, name: users.name, email: users.email, isPlatformAdmin: users.isPlatformAdmin })
    .from(users)
    .where(eq(users.id, session.user.id))
    .limit(1);

  if (!row?.isPlatformAdmin) redirect("/dashboard?error=forbidden");

  // Sidebar feedback badge — count of status='new'. Cheap; runs on
  // every layout render. router.refresh() inside the detail page
  // keeps it fresh after a status change.
  const [{ feedbackNewCount }] = await db
    .select({ feedbackNewCount: count() })
    .from(feedback)
    .where(eq(feedback.status, "new"));

  return (
    <div className="flex min-h-screen bg-background-admin text-foreground">
      <AdminSidebar feedbackNewCount={Number(feedbackNewCount)} />
      <div className="flex flex-1 flex-col">
        <AdminHeader userName={row.name} userEmail={row.email} />
        <main className="flex-1 px-8 py-8">
          <AdminPageTransition>{children}</AdminPageTransition>
        </main>
      </div>
    </div>
  );
}
