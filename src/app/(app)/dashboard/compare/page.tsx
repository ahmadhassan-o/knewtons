// Owner-only cross-branch comparison surface. Side-by-side metrics,
// composite performance scores, and 12-month YoY trends. Reads existing
// Phase A/B data — no new tables.
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { eq, and, asc } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { memberships } from "@/db/schema/memberships";
import { users } from "@/db/schema/auth";
import { BranchCompare } from "@/components/owner/dashboard/branch-compare";

export default async function ComparePage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) redirect("/sign-in");

  const [userRow] = await db
    .select({ isPlatformAdmin: users.isPlatformAdmin })
    .from(users)
    .where(eq(users.id, session.user.id))
    .limit(1);

  const [m] = await db
    .select({ role: memberships.role })
    .from(memberships)
    .where(
      and(
        eq(memberships.userId, session.user.id),
        eq(memberships.isActive, true),
      ),
    )
    .orderBy(asc(memberships.createdAt))
    .limit(1);

  if (!userRow?.isPlatformAdmin && (!m || m.role !== "owner")) {
    redirect("/dashboard");
  }

  return <BranchCompare />;
}
