// Settings hub stub. The five real sub-pages (institution, branches, team,
// subscription, profile) ship in prompt 7c — this page lists them as
// disabled rows so the sidebar's Settings link doesn't 404 in the meantime.
import {
  Building2,
  GitBranch,
  Users,
  CreditCard,
  UserCircle,
  Settings as SettingsIcon,
  Lock,
} from "lucide-react";

const SECTIONS = [
  {
    icon: Building2,
    title: "Institution",
    description: "Name, slug, branding, custom domain.",
  },
  {
    icon: GitBranch,
    title: "Branches",
    description: "Add, edit, deactivate branches; assign heads.",
  },
  {
    icon: Users,
    title: "Team",
    description: "Invite teachers, accountants, admins. Change roles.",
  },
  {
    icon: CreditCard,
    title: "Subscription",
    description: "Current plan, features, contact-to-upgrade.",
  },
  {
    icon: UserCircle,
    title: "Profile",
    description: "Your name, photo, CNIC, password.",
  },
];

export default function SettingsHubPage() {
  return (
    <div className="mx-auto w-full max-w-3xl">
      <header className="flex items-start gap-3">
        <div className="grid size-11 place-items-center rounded-xl bg-primary-100 text-primary-700">
          <SettingsIcon className="size-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Settings
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Configure your institution, team, and account. Sub-pages land in part 7c.
          </p>
        </div>
      </header>

      <div className="mt-8 grid gap-2.5">
        {SECTIONS.map(({ icon: Icon, title, description }) => (
          <div
            key={title}
            className="flex items-center gap-4 rounded-xl border border-border-soft bg-card px-4 py-4 opacity-70"
          >
            <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary-50 text-primary-700">
              <Icon className="size-4" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-semibold text-foreground">{title}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-background-subtle px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-tertiary-foreground">
              <Lock className="size-3" />
              Coming in 7c
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
