// Public landing page. Moss & Oat palette, sans-serif throughout, Framer Motion
// for the orchestrated reveals (page enter, scroll-triggered fade-ups, list
// staggers). Marked client because Framer's motion.* components require it;
// Next.js still prerenders the static markup at build time.
"use client";
import Link from "next/link";
import { motion } from "framer-motion";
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
  ChevronDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/brand/logo";
import { SiteHeader } from "@/components/marketing/site-header";
import { DashboardIllustration } from "@/components/marketing/dashboard-illustration";
import { Counter } from "@/components/marketing/counter";
import { fadeUp, stagger, staggerItem } from "@/lib/motion";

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
      "Per-month fee vouchers, fines, concessions",
      "Parent portal with WhatsApp updates",
      "Board exam result import",
    ],
    badge: null as string | null,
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
    badge: "Most popular",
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
    badge: null,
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

const NUMBERS = [
  { value: 2, suffix: "", label: "Institutions onboarded" },
  { value: 200, suffix: "+", label: "Students managed" },
  { value: 14, suffix: "-day", label: "Free trial" },
];

export default function MarketingPage() {
  return (
    <main className="flex flex-1 flex-col bg-background">
      <SiteHeader />

      {/* Hero — page enter via stagger; illustration delayed slightly. */}
      <section className="relative flex min-h-[80vh] items-center bg-background">
        <div className="mx-auto grid w-full max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:px-8 lg:py-24">
          <motion.div initial="initial" animate="animate" variants={stagger}>
            <motion.p
              variants={staggerItem}
              className="text-xs font-semibold uppercase tracking-[0.22em] text-primary-600"
            >
              Built for Pakistani institutions
            </motion.p>
            <motion.h1
              variants={staggerItem}
              className="mt-5 text-balance text-5xl font-bold tracking-tight text-foreground sm:text-6xl lg:text-7xl"
              style={{ letterSpacing: "-0.02em" }}
            >
              Run your school or college, end-to-end.
            </motion.h1>
            <motion.p
              variants={staggerItem}
              className="mt-6 max-w-xl text-pretty text-lg text-muted-foreground"
            >
              Knewtons handles admissions, fee vouchers, attendance, exams, and result cards — all
              the operations Pakistani schools and colleges actually need, in one platform.
            </motion.p>
            <motion.div variants={staggerItem} className="mt-9 flex flex-wrap gap-3">
              <Link href="/sign-up">
                <Button size="lg" variant="action">
                  Start free 14-day trial
                  <ArrowRight className="size-4" />
                </Button>
              </Link>
              <Link href="#contact">
                <Button size="lg" variant="outline">
                  Book a demo
                </Button>
              </Link>
            </motion.div>
            <motion.p variants={staggerItem} className="mt-4 text-sm text-tertiary-foreground">
              No credit card required · Setup in under 10 minutes
            </motion.p>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="relative hidden lg:block"
          >
            <div className="absolute -inset-6 -z-10 rounded-3xl bg-primary-100/50 blur-2xl" aria-hidden />
            <DashboardIllustration className="w-full rounded-2xl shadow-[0_24px_60px_-30px_rgba(20,26,16,0.35)] ring-1 ring-border-soft" />
          </motion.div>
        </div>

        {/* Scroll cue — small bouncing chevron in moss. */}
        <motion.div
          aria-hidden
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.7, y: [0, 6, 0] }}
          transition={{ delay: 0.6, duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
          className="absolute bottom-6 left-1/2 -translate-x-1/2 text-primary-600"
        >
          <ChevronDown className="size-5" />
        </motion.div>
      </section>

      {/* Trust strip with animated counters. */}
      <section className="border-y border-border bg-primary-50/60">
        <div className="mx-auto flex max-w-7xl flex-col items-stretch gap-4 px-4 py-5 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
          <p className="text-sm text-muted-foreground">
            Used by schools and colleges across{" "}
            <span className="font-medium text-foreground">
              Lahore <span className="mx-2 text-border-strong">·</span> Karachi
              <span className="mx-2 text-border-strong">·</span> Islamabad
              <span className="mx-2 text-border-strong">·</span> Faisalabad
            </span>
          </p>
          <ul className="grid grid-cols-3 gap-4 md:gap-8">
            {NUMBERS.map((n) => (
              <li key={n.label} className="text-center md:text-right">
                <Counter
                  to={n.value}
                  suffix={n.suffix}
                  className="text-2xl font-bold tabular-nums text-foreground"
                />
                <span className="ml-1.5 text-xs text-tertiary-foreground">{n.label}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Why Knewtons — scroll fade with stagger. */}
      <section id="features" className="bg-background-subtle py-20">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <motion.div {...fadeUp} className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary-600">
              Why Knewtons
            </p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              Built for the way Pakistani institutions actually run.
            </h2>
          </motion.div>
          <motion.div
            initial="initial"
            whileInView="animate"
            viewport={{ once: true, margin: "-50px" }}
            variants={stagger}
            className="mt-14 grid gap-6 md:grid-cols-2"
          >
            {FEATURES.map(({ icon: Icon, title, body }) => (
              <motion.div
                key={title}
                variants={staggerItem}
                whileHover={{ y: -2 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="rounded-xl border border-border-soft bg-card p-6 shadow-[0_1px_0_rgba(20,26,16,0.03)] transition-[border-color,box-shadow] hover:border-primary-600 hover:shadow-[0_8px_24px_-12px_rgba(61,74,53,0.18)]"
              >
                <div className="flex size-11 items-center justify-center rounded-lg bg-primary-50 text-primary-600">
                  <Icon className="size-5" />
                </div>
                <h3 className="mt-4 text-lg font-semibold text-foreground">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{body}</p>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* For every institution type. */}
      <section id="schools" className="bg-background py-20">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8" id="colleges">
          <motion.div {...fadeUp} className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary-600">
              For every institution
            </p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              Built for every institution type.
            </h2>
          </motion.div>
          <motion.div
            initial="initial"
            whileInView="animate"
            viewport={{ once: true, margin: "-50px" }}
            variants={stagger}
            className="mt-14 grid gap-6 md:grid-cols-3"
          >
            {INSTITUTION_TYPES.map(({ icon: Icon, title, bullets, badge }) => (
              <motion.div
                key={title}
                variants={staggerItem}
                whileHover={{ y: -2 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className={
                  "relative rounded-xl border bg-card p-6 shadow-[0_1px_0_rgba(20,26,16,0.03)] transition-[border-color,box-shadow] hover:shadow-[0_10px_28px_-14px_rgba(61,74,53,0.22)] " +
                  (badge
                    ? "border-accent ring-2 ring-accent/40 md:scale-[1.02]"
                    : "border-border-soft hover:border-primary-600")
                }
              >
                {badge && (
                  <span className="absolute -top-3 left-6 rounded-full bg-accent px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-accent-foreground">
                    {badge}
                  </span>
                )}
                <div className="flex size-11 items-center justify-center rounded-lg bg-primary-50 text-primary-600">
                  <Icon className="size-5" />
                </div>
                <h3 className="mt-4 text-lg font-semibold text-foreground">{title}</h3>
                <ul className="mt-4 space-y-2.5">
                  {bullets.map((b) => (
                    <li key={b} className="flex items-start gap-2 text-sm text-muted-foreground">
                      <Check className="mt-0.5 size-4 shrink-0 text-primary-600" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* How it works — big numerals with a dashed connector line. */}
      <section className="bg-background-subtle py-20">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <motion.div {...fadeUp} className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary-600">
              How it works
            </p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              From signup to live in three steps.
            </h2>
          </motion.div>
          <motion.ol
            initial="initial"
            whileInView="animate"
            viewport={{ once: true, margin: "-50px" }}
            variants={stagger}
            className="relative mt-14 grid gap-10 md:grid-cols-3"
          >
            {/* Dashed connector — desktop only. */}
            <span
              aria-hidden
              className="pointer-events-none absolute left-0 right-0 top-8 hidden border-t-2 border-dashed border-border-strong md:block"
            />
            {STEPS.map((s) => (
              <motion.li key={s.n} variants={staggerItem} className="relative">
                <div className="relative inline-block rounded-xl bg-background-subtle px-2 text-[48px] font-bold leading-none text-primary-600">
                  {s.n}
                </div>
                <h3 className="mt-3 text-xl font-bold text-foreground">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
              </motion.li>
            ))}
          </motion.ol>
        </div>
      </section>

      {/* Pricing teaser — single card, gold accent border. */}
      <section id="pricing" className="bg-background py-20">
        <div className="mx-auto w-full max-w-3xl px-4 sm:px-6 lg:px-8">
          <motion.div
            {...fadeUp}
            className="rounded-2xl border-2 border-accent bg-card p-10 text-center shadow-[0_8px_30px_-18px_rgba(168,153,104,0.5)]"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary-600">
              Pricing
            </p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-foreground">
              Free 14-day trial.
            </h2>
            <p className="mt-4 text-sm text-muted-foreground">
              Final pricing announced soon — currently in private beta with select institutions.
            </p>
            <div className="mt-8 flex justify-center">
              <Link href="/sign-up">
                <Button size="lg" variant="action">
                  Get early access
                  <ArrowRight className="size-4" />
                </Button>
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Closing CTA — moss-700 with drifting gold dots. */}
      <ClosingCTA />

      <SiteFooter />
    </main>
  );
}

function ClosingCTA() {
  return (
    <section
      id="contact"
      className="relative overflow-hidden bg-primary-700 py-20 text-[#f0ead8]"
    >
      {/* Subtle drifting gold dots — pure CSS, very low opacity. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.06]">
        <div className="km-drift absolute left-[8%] top-[18%] h-1.5 w-1.5 rounded-full bg-accent" />
        <div className="km-drift-alt absolute left-[18%] top-[64%] h-2 w-2 rounded-full bg-accent" />
        <div className="km-drift absolute left-[34%] top-[28%] h-1 w-1 rounded-full bg-accent" />
        <div className="km-drift-alt absolute right-[28%] top-[44%] h-2.5 w-2.5 rounded-full bg-accent" />
        <div className="km-drift absolute right-[14%] top-[20%] h-1 w-1 rounded-full bg-accent" />
        <div className="km-drift-alt absolute right-[8%] top-[72%] h-1.5 w-1.5 rounded-full bg-accent" />
        <div className="km-drift absolute left-[52%] top-[78%] h-1.5 w-1.5 rounded-full bg-accent" />
      </div>
      <motion.div
        {...fadeUp}
        className="relative z-10 mx-auto w-full max-w-4xl px-4 text-center sm:px-6 lg:px-8"
      >
        <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
          Ready to modernize how your school or college runs?
        </h2>
        <p className="mt-4 text-lg text-[#f0ead8]/85">
          Spend less time on paperwork. More on education.
        </p>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          <Link href="/sign-up">
            <Button size="lg" variant="action">
              Start free trial
            </Button>
          </Link>
          <Link href="#contact">
            <Button
              size="lg"
              variant="outline"
              className="border-[#f0ead8]/40 bg-transparent text-[#f0ead8] hover:bg-[#f0ead8]/10 hover:text-[#f0ead8]"
            >
              Talk to us
            </Button>
          </Link>
        </div>
      </motion.div>
    </section>
  );
}

function SiteFooter() {
  return (
    <footer className="bg-[#0a0a0a] py-14 text-[#f0ead8]/80">
      <div className="mx-auto grid w-full max-w-7xl gap-10 px-4 sm:px-6 md:grid-cols-4 lg:px-8">
        <div>
          <Logo size="md" inverse />
          <p className="mt-4 max-w-xs text-sm text-[#f0ead8]/60">
            The operating system for Pakistani schools and colleges.
          </p>
          <p className="mt-3 text-xs uppercase tracking-wider text-[#f0ead8]/40">
            Built in Pakistan with care
          </p>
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
      <div className="mx-auto mt-10 w-full max-w-7xl border-t border-[#f0ead8]/10 px-4 pt-6 text-xs text-[#f0ead8]/40 sm:px-6 lg:px-8">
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
      <h4 className="text-xs font-semibold uppercase tracking-wider text-[#f0ead8]">{title}</h4>
      <ul className="mt-4 space-y-2.5 text-sm">
        {links.map((l) => (
          <li key={l.label}>
            <Link href={l.href} className="text-[#f0ead8]/60 transition hover:text-[#f0ead8]">
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
