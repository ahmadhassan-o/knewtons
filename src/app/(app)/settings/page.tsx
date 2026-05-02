// Settings overview. Cards for each accessible sub-page — same filter
// rules as the tabs, just laid out as a 2-up grid so it's quick to scan.
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import Link from "next/link";
import { eq, and, asc } from "drizzle-orm";
import {
  Building2,
  GitBranch,
  Users,
  CreditCard,
  UserCircle,
  ArrowRight,
} from "lucide-react";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { memberships } from "@/db/schema/memberships";
import { hasPermission, type Role, type Permission } from "@/lib/permissions";

type SettingCard = {
  href: string;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: Permission;
};

const CARDS: SettingCard[] = [
  {
    href: "/settings/institution",
    title: "Institution",
    description: "Name, slug, branding, custom domain.",
    icon: Building2,
    permission: "manage_institution",
  },
  {
    href: "/settings/branches",
    title: "Branches",
    description: "Add, edit, deactivate branches; assign heads.",
    icon: GitBranch,
    permission: "manage_branches",
  },
  {
    href: "/settings/team",
    title: "Team",
    description: "Invite teachers, accountants, admins. Change roles.",
    icon: Users,
    permission: "manage_team",
  },
  {
    href: "/settings/subscription",
    title: "Subscription",
    description: "Current plan, features, contact-to-upgrade.",
    icon: CreditCard,
    permission: "manage_subscription",
  },
  {
    href: "/settings/profile",
    title: "Profile",
    description: "Your name, photo, CNIC, password.",
    icon: UserCircle,
  },
];

export default async function SettingsHubPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) redirect("/sign-in");

  const [membership] = await db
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
  if (!membership) redirect("/onboarding");
  const role = membership.role as Role;

  const visible = CARDS.filter((c) => !c.permission || hasPermission(role, c.permission));

  return (
    <div>
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
          Settings
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Configure your institution and account.
        </p>
      </header>

      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        {visible.map(({ href, title, description, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className="group flex items-start gap-4 rounded-xl border border-border-soft bg-card p-5 shadow-[0_1px_0_rgba(20,26,16,0.03)] transition hover:-translate-y-0.5 hover:border-primary-200 hover:shadow-[0_8px_24px_-12px_rgba(61,74,53,0.18)]"
          >
            <div className="grid size-11 shrink-0 place-items-center rounded-lg bg-primary-100 text-primary-700">
              <Icon className="size-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-foreground">{title}</p>
              <p className="mt-1 text-xs text-muted-foreground">{description}</p>
            </div>
            <ArrowRight className="size-4 shrink-0 text-tertiary-foreground transition group-hover:translate-x-0.5 group-hover:text-primary-700" />
          </Link>
        ))}
      </div>
    </div>
  );
}
