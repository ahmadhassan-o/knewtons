// Public landing page served at the root of the marketing host. Sans-serif
// throughout, indigo brand, no stock imagery — only inline SVG.
import Link from "next/link";
import {
  ArrowRight,
  Receipt,
  GraduationCap,
  Building2,
  MessageSquare,
  School,
  BookOpen,
  Library,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/brand/logo";
import { SiteHeader } from "@/components/marketing/site-header";
import { DashboardIllustration } from "@/components/marketing/dashboard-illustration";

const FEATURES = [
  {
    icon: Receipt,
    title: "Pakistani fee voucher engine",
    body: "Multi-copy printed vouchers for Bank, School, and Parent. KuickPay & 1-Bill ready. Late fees, scholarships, sibling discounts, and defaulter tracking — all built in.",
  },
  {
    icon: GraduationCap,
    title: "Truly flexible exam system",
    body: "Annual, term-with-final, weighted terms, semester, continuous assessment, board mocks. IBCC 10-point grading, HEC 4.0 GPA, and custom scales — pick what your institution actually uses.",
  },
  {
    icon: Building2,
    title: "Multi-branch from day one",
    body: "Run multiple campuses under one institution. Custom domains, white-label branding, branch-scoped reports. Built for school chains and college networks.",
  },
  {
    icon: MessageSquare,
    title: "WhatsApp + SMS native",
    body: "Auto fee reminders, attendance alerts, exam result notifications. Your parents engage on WhatsApp — Knewtons meets them there.",
  },
];

const INSTITUTION_TYPES = [
  {
    icon: School,
    title: "For Schools",
    bullets: [
      "Pre-K through Matriculation classes",
      "Section-wise attendance & timetables",
      "Per-month fee vouchers, fines, and concessions",
      "Parent portal with WhatsApp updates",
      "Board exam result import",
    ],
  },
  {
    icon: BookOpen,
    title: "For Intermediate Colleges",
    bullets: [
      "FA, FSc, ICS, ICom — every group covered",
      "Roll-number-style admit cards & seat plans",
      "Per-subject teacher assignments",
      "Mock exams aligned to BISE patterns",
      "Defaulter & dues reports for the principal",
    ],
  },
  {
    icon: Library,
    title: "For Degree Colleges",
    bullets: [
      "Semester-based course registration",
      "HEC-aligned 4.0 GPA & transcripts",
      "Faculty & department workflows",
      "Scholarships & financial-aid tracking",
      "Alumni records you can actually search",
    ],
  },
];

const STEPS = [
  {
    n: "1",
    title: "Sign up & set up your institution",
    body: "Create your tenant in minutes. Configure branches, classes, fee structure, and academic calendar through a guided wizard.",
  },
  {
    n: "2",
    title: "Invite your team",
    body: "Add accountants, teachers, and admins with role-based permissions. Bulk-import students and parents.",
  },
  {
    n: "3",
    title: "Go live",
    body: "Generate vouchers, mark attendance, run exams. Your parents and students get instant access through the portal.",
  },
];

export default function MarketingPage() {
  return (
    <main className="flex flex-1 flex-col bg-background">
      <SiteHeader />

      {/* Hero */}
      <section
        className="relative flex min-h-[80vh] items-center"
        style={{ background: "radial-gradient(at top, #eef2ff 0%, #ffffff 60%)" }}
      >
        <div className="mx-auto grid w-full max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:px-8 lg:py-24">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary-700">
              Built for Pakistani institutions
            </p>
            <h1 className="mt-5 text-balance text-5xl font-bold tracking-tight text-slate-900 sm:text-6xl lg:text-7xl">
              Run your school or college, end-to-end.
            </h1>
            <p className="mt-6 max-w-xl text-pretty text-lg text-slate-600">
              Knewtons handles admissions, fee vouchers, attendance, exams, and result cards — all
              the operations Pakistani schools and colleges actually need, in one platform.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link href="/sign-up">
                <Button size="lg" className="bg-primary text-primary-foreground hover:bg-primary-700">
                  Start free 14-day trial
                  <ArrowRight className="size-4" />
                </Button>
              </Link>
              <Link href="#contact">
                <Button size="lg" variant="outline">
                  Book a demo
                </Button>
              </Link>
            </div>
            <p className="mt-4 text-sm text-slate-500">
              No credit card required · Setup in under 10 minutes
            </p>
          </div>
          <div className="relative hidden lg:block">
            <div className="absolute -inset-6 -z-10 rounded-3xl bg-primary-50 blur-2xl" aria-hidden />
            <DashboardIllustration className="w-full rounded-2xl shadow-xl ring-1 ring-border" />
          </div>
        </div>
      </section>

      {/* Trust strip */}
      <section className="border-y border-border bg-muted">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 text-sm text-muted-foreground sm:px-6 lg:px-8">
          <span>
            Used by schools and colleges across{" "}
            <span className="font-medium text-slate-700">Lahore, Karachi, Islamabad, Faisalabad</span>
          </span>
          <span className="rounded-full bg-accent-100 px-2 py-0.5 text-xs font-semibold uppercase tracking-wider text-warning-fg">
            Coming soon
          </span>
        </div>
      </section>

      {/* Why Knewtons */}
      <section id="features" className="mx-auto w-full max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary-700">
            Why Knewtons
          </p>
          <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Built for the way Pakistani institutions actually run.
          </h2>
        </div>
        <div className="mt-14 grid gap-6 md:grid-cols-2">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <div
              key={title}
              className="rounded-xl border border-border bg-background p-6 shadow-sm transition hover:shadow-md"
            >
              <div className="flex size-11 items-center justify-center rounded-lg bg-primary-50 text-primary-700">
                <Icon className="size-5" />
              </div>
              <h3 className="mt-4 text-lg font-semibold text-slate-900">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* For every institution type */}
      <section id="schools" className="bg-muted py-20">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary-700">
              For every institution
            </p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              Built for every institution type.
            </h2>
          </div>
          <div className="mt-14 grid gap-6 md:grid-cols-3">
            {INSTITUTION_TYPES.map(({ icon: Icon, title, bullets }) => (
              <div
                key={title}
                className="rounded-xl border border-border bg-background p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className="flex size-11 items-center justify-center rounded-lg bg-primary-50 text-primary-700">
                  <Icon className="size-5" />
                </div>
                <h3 className="mt-4 text-lg font-semibold text-slate-900">{title}</h3>
                <ul className="mt-4 space-y-2.5">
                  {bullets.map((b) => (
                    <li key={b} className="flex items-start gap-2 text-sm text-slate-600">
                      <Check className="mt-0.5 size-4 shrink-0 text-primary-600" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto w-full max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary-700">
            How it works
          </p>
          <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            From signup to live in three steps.
          </h2>
        </div>
        <ol className="mt-14 grid gap-8 md:grid-cols-3">
          {STEPS.map((s) => (
            <li key={s.n} className="relative">
              <div className="text-6xl font-bold leading-none text-primary-100">{s.n}</div>
              <h3 className="mt-3 text-xl font-bold text-slate-900">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Pricing teaser */}
      <section id="pricing" className="bg-muted py-20">
        <div className="mx-auto w-full max-w-3xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-border bg-background p-10 text-center shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary-700">
              Pricing
            </p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-900">
              Plans start with a free 14-day trial.
            </h2>
            <p className="mt-4 text-sm text-slate-600">
              Final pricing announced soon — currently in private beta with select institutions.
            </p>
            <div className="mt-8 flex justify-center">
              <Link href="/sign-up">
                <Button size="lg" className="bg-primary text-primary-foreground hover:bg-primary-700">
                  Get early access
                  <ArrowRight className="size-4" />
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Closing CTA */}
      <section id="contact" className="bg-primary-700 py-20 text-white">
        <div className="mx-auto w-full max-w-4xl px-4 text-center sm:px-6 lg:px-8">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Ready to modernize how your school or college runs?
          </h2>
          <p className="mt-4 text-lg text-primary-100">
            Spend less time on paperwork. More on education.
          </p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <Link href="/sign-up">
              <Button
                size="lg"
                className="bg-white text-primary-700 hover:bg-primary-50"
              >
                Start free trial
              </Button>
            </Link>
            <Link href="#contact">
              <Button
                size="lg"
                variant="outline"
                className="border-white/40 bg-transparent text-white hover:bg-white/10"
              >
                Talk to us
              </Button>
            </Link>
          </div>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}

function SiteFooter() {
  return (
    <footer className="bg-slate-900 py-14 text-slate-300">
      <div className="mx-auto grid w-full max-w-7xl gap-10 px-4 sm:px-6 md:grid-cols-4 lg:px-8">
        <div>
          <Logo size="md" mono onDark />
          <p className="mt-4 max-w-xs text-sm text-slate-400">
            The operating system for Pakistani schools and colleges.
          </p>
          <p className="mt-3 text-xs uppercase tracking-wider text-slate-500">Built in Pakistan</p>
        </div>
        <FooterColumn
          title="Product"
          links={[
            { href: "#features", label: "Features" },
            { href: "#pricing", label: "Pricing" },
            { href: "#", label: "Roadmap" },
          ]}
        />
        <FooterColumn
          title="Resources"
          links={[
            { href: "#", label: "Documentation" },
            { href: "#", label: "Help Center" },
            { href: "#", label: "Status" },
          ]}
        />
        <FooterColumn
          title="Company"
          links={[
            { href: "#", label: "About" },
            { href: "#contact", label: "Contact" },
            { href: "#", label: "Privacy" },
            { href: "#", label: "Terms" },
          ]}
        />
      </div>
      <div className="mx-auto mt-10 w-full max-w-7xl border-t border-slate-800 px-4 pt-6 text-xs text-slate-500 sm:px-6 lg:px-8">
        © {new Date().getFullYear()} Knewtons. Made with care in Pakistan.
      </div>
    </footer>
  );
}

function FooterColumn({
  title,
  links,
}: {
  title: string;
  links: { href: string; label: string }[];
}) {
  return (
    <div>
      <h4 className="text-xs font-semibold uppercase tracking-wider text-white">{title}</h4>
      <ul className="mt-4 space-y-2.5 text-sm">
        {links.map((l) => (
          <li key={l.label}>
            <Link href={l.href} className="text-slate-400 transition hover:text-white">
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
