// Public landing page. Moss & Oat palette, Poppins throughout, Framer Motion
// for orchestrated reveals. Marked client because Framer's motion.* needs it;
// Next.js still prerenders the static markup at build time.
"use client";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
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
  ChevronRight,
  Sparkles,
} from "lucide-react";
import { Fragment } from "react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/brand/logo";
import { SiteHeader } from "@/components/marketing/site-header";
import { AnimatedDashboardPreview } from "@/components/marketing/animated-dashboard-preview";
import { AnimatedCounter } from "@/components/marketing/animated-counter";
import { VoucherStack } from "@/components/marketing/voucher-stack";
import { GradeScale } from "@/components/marketing/grade-scale";
import { GoldParticles } from "@/components/marketing/gold-particles";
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
    align: "left" as const,
    bullets: [
      "Pre-K through Matriculation classes",
      "Section-wise attendance & timetables",
      "Per-month fee vouchers, fines, concessions",
      "Parent portal with WhatsApp updates",
      "Board exam result import",
    ],
  },
  {
    icon: BookOpen,
    title: "For Intermediate Colleges",
    align: "right" as const,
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
    align: "left" as const,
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
    title: "Sign up & set up",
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

      <Hero />
      <TrustStrip />
      <FeatureGrid />
      <FeeEngineSection />
      <ExamEngineSection />
      <ByTheNumbers />
      <InstitutionTypes />
      <HowItWorks />
      <PricingTeaser />
      <Testimonial />
      <ClosingCTA />
      <SiteFooter />
    </main>
  );
}

function Hero() {
  return (
    <section className="relative isolate overflow-hidden bg-gradient-to-b from-primary-50 via-white to-white pt-10 pb-16 lg:pt-14 lg:pb-24">
      {/* Soft brand orbs — decorative, blurred, layered for depth. */}
      <div
        aria-hidden
        className="pointer-events-none absolute -right-32 -top-24 -z-10 size-[520px] rounded-full bg-primary-500/20 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -left-40 top-1/3 -z-10 size-[420px] rounded-full bg-primary-700/10 blur-3xl"
      />
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid w-full items-center gap-12 lg:grid-cols-[58fr_42fr] lg:gap-10">
          <div>
            <motion.span
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 px-3 py-1.5 text-xs font-semibold text-primary-700 ring-1 ring-inset ring-primary-100"
            >
              <Sparkles className="size-3.5 text-accent" />
              Built for Pakistani schools &amp; colleges
            </motion.span>

            <motion.h1
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="mt-5 text-balance text-3xl font-bold leading-[1.05] tracking-tight text-gray-900 sm:text-4xl lg:text-5xl"
            >
              Stop juggling tools. Run your school{" "}
              <span className="bg-gradient-to-r from-primary-600 to-primary-500 bg-clip-text text-transparent">
                in one place
              </span>
              .
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="mt-6 max-w-[600px] text-lg leading-relaxed text-gray-600 lg:text-xl"
            >
              Generate fee vouchers in 30 seconds. Mark attendance with a QR code.
              Send report cards to 500 parents in one click. Knewtons handles
              admissions, fees, attendance, exams, and parent communications — in
              one platform built for how Pakistani institutions actually work.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center"
            >
              <Link
                href="/sign-up"
                className="group/cta inline-flex items-center justify-center gap-2 rounded-lg bg-primary-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-all hover:-translate-y-px hover:bg-primary-700 hover:shadow-md"
              >
                Start free 14-day trial
                <ArrowRight className="size-4 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/cta:translate-x-[3px]" />
              </Link>
              <a
                href="mailto:hello@knewtons.online"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-white px-6 py-3 text-sm font-semibold text-gray-700 ring-1 ring-gray-200 transition-all hover:bg-gray-50 hover:text-gray-900"
              >
                Book a demo
              </a>
            </motion.div>

            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.5, delay: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="mt-5 text-sm text-gray-500"
            >
              No credit card required · 14-day free trial · Setup in 10 minutes
            </motion.p>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="lg:pl-2"
          >
            <AnimatedDashboardPreview />
          </motion.div>
        </div>
      </div>
    </section>
  );
}

function TrustStrip() {
  return (
    <section className="border-y border-border bg-primary-50/60 py-6">
      <div className="mx-auto grid w-full max-w-7xl grid-cols-1 gap-6 px-4 text-center sm:grid-cols-3 sm:px-6 lg:px-8">
        {[
          { to: 200, suffix: "+", label: "Students managed" },
          { to: 12, suffix: "+", label: "Branches connected" },
          { to: 5000, suffix: "+", label: "Vouchers generated" },
        ].map((s) => (
          <div key={s.label}>
            <AnimatedCounter
              to={s.to}
              suffix={s.suffix}
              className="text-3xl font-bold tabular-nums text-primary-700 md:text-4xl"
            />
            <span className="ml-2 text-sm text-primary-700/80">{s.label}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function FeatureGrid() {
  return (
    <section id="features" className="bg-background-subtle py-24">
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div {...fadeUp} className="mx-auto max-w-2xl text-center">
          <p className="text-[12px] font-medium uppercase tracking-[0.1em] text-primary-700">
            Why Knewtons
          </p>
          <h2 className="mt-3 text-balance text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Built for the way Pakistani institutions actually run.
          </h2>
        </motion.div>
        <motion.div
          initial="initial"
          whileInView="animate"
          viewport={{ once: true, margin: "-100px" }}
          variants={stagger}
          className="mt-14 grid gap-5 md:grid-cols-2"
        >
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <motion.div
              key={title}
              variants={staggerItem}
              whileHover={{ y: -4 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="rounded-[14px] border border-border-soft bg-card p-6 shadow-[0_1px_0_rgba(20,26,16,0.03)] transition-[border-color,box-shadow] hover:border-primary-600 hover:shadow-[0_12px_32px_rgba(61,74,53,0.10)]"
            >
              <div className="grid size-10 place-items-center rounded-lg bg-primary-100 text-primary-700">
                <Icon className="size-5" />
              </div>
              <h3 className="mt-4 text-base font-semibold tracking-tight text-foreground md:text-lg">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{body}</p>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  );
}

function FeeEngineSection() {
  return (
    <section className="bg-primary-50/40 py-24">
      <div className="mx-auto grid w-full max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
        <motion.div
          {...fadeUp}
          className="order-2 lg:order-1"
        >
          <p className="text-[12px] font-medium uppercase tracking-[0.1em] text-primary-700">
            Pakistani-native fee engine
          </p>
          <h2 className="mt-3 text-balance text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Fee voucher engine, the way Pakistan actually pays.
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground md:text-base">
            Three-copy printed vouchers, KuickPay-ready, late fee logic that matches every
            board's rules — and a defaulter dashboard you can actually drive from.
          </p>
          <ul className="mt-6 space-y-3">
            {[
              "Multi-copy: Bank · School · Parent printed in one click",
              "KuickPay & 1-Bill PSIDs — parents pay from any banking app",
              "Sibling discounts, scholarships, and concession audits",
            ].map((b) => (
              <li key={b} className="flex items-start gap-2.5 text-sm text-foreground">
                <Check className="mt-0.5 size-5 shrink-0 text-primary-600" />
                <span>{b}</span>
              </li>
            ))}
          </ul>
          <Link
            href="#features"
            className="group mt-7 inline-flex items-center gap-1.5 text-sm font-medium text-primary-700 hover:text-primary-900"
          >
            Learn more
            <ChevronRight className="size-4 transition-transform group-hover:translate-x-1" />
          </Link>
        </motion.div>
        <motion.div {...fadeUp} className="order-1 lg:order-2">
          <VoucherStack />
        </motion.div>
      </div>
    </section>
  );
}

function ExamEngineSection() {
  return (
    <section className="bg-background py-24">
      <div className="mx-auto grid w-full max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
        <motion.div {...fadeUp}>
          <GradeScale />
        </motion.div>
        <motion.div {...fadeUp}>
          <p className="text-[12px] font-medium uppercase tracking-[0.1em] text-primary-700">
            Flexible exam engine
          </p>
          <h2 className="mt-3 text-balance text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Exam engine that bends, not breaks.
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground md:text-base">
            Whatever scheme your institution uses — annual, term-with-final, semester,
            continuous, or board mocks — Knewtons matches it. Switch grading scales without
            re-mapping a single mark.
          </p>
          <ul className="mt-6 space-y-3">
            {[
              "IBCC 10-point grading, HEC 4.0 GPA, custom scales side-by-side",
              "Weighted terms with auto-aggregated finals",
              "Result cards that look like the boards your parents trust",
            ].map((b) => (
              <li key={b} className="flex items-start gap-2.5 text-sm text-foreground">
                <Check className="mt-0.5 size-5 shrink-0 text-primary-600" />
                <span>{b}</span>
              </li>
            ))}
          </ul>
          <Link
            href="#features"
            className="group mt-7 inline-flex items-center gap-1.5 text-sm font-medium text-primary-700 hover:text-primary-900"
          >
            Learn more
            <ChevronRight className="size-4 transition-transform group-hover:translate-x-1" />
          </Link>
        </motion.div>
      </div>
    </section>
  );
}

function ByTheNumbers() {
  return (
    <section className="bg-primary-700 py-20 text-[#f0ead8]">
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.p
          {...fadeUp}
          className="text-center text-[12px] font-medium uppercase tracking-[0.16em] text-[#f0ead8]/70"
        >
          By the numbers
        </motion.p>
        <div className="mt-8 grid grid-cols-1 items-center gap-y-8 sm:grid-cols-[1fr_auto_1fr_auto_1fr]">
          {[
            { to: 10000, suffix: "+", label: "Vouchers" },
            { to: 200, suffix: "+", label: "Active educators" },
            { to: 98, suffix: "%", label: "Uptime" },
          ].map((s, i) => (
            <Fragment key={s.label}>
              <div className="text-center">
                <AnimatedCounter
                  to={s.to}
                  suffix={s.suffix}
                  className="block text-3xl font-bold tabular-nums tracking-tight md:text-4xl"
                />
                <span className="mt-2 inline-block text-sm uppercase tracking-[0.14em] text-[#f0ead8]/80">
                  {s.label}
                </span>
              </div>
              {i < 2 && (
                <span
                  aria-hidden
                  className="hidden h-12 w-px bg-accent/60 sm:block"
                />
              )}
            </Fragment>
          ))}
        </div>
      </div>
    </section>
  );
}

function InstitutionTypes() {
  return (
    <section id="schools" className="bg-background py-24">
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8" id="colleges">
        <motion.div {...fadeUp} className="mx-auto max-w-2xl text-center">
          <p className="text-[12px] font-medium uppercase tracking-[0.1em] text-primary-700">
            For every institution
          </p>
          <h2 className="mt-3 text-balance text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Built for every institution type.
          </h2>
        </motion.div>
        <div className="mt-16 space-y-10">
          {INSTITUTION_TYPES.map(({ icon: Icon, title, bullets, align }) => (
            <motion.article
              key={title}
              initial={{ opacity: 0, x: align === "left" ? -32 : 32 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, margin: "-100px" }}
              transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
              className={
                "rounded-2xl border border-border-soft bg-card p-7 shadow-[0_1px_0_rgba(20,26,16,0.03)] sm:max-w-2xl " +
                (align === "left" ? "mr-auto" : "ml-auto")
              }
            >
              <div className="flex items-start gap-5">
                <div className="grid size-12 shrink-0 place-items-center rounded-lg bg-primary-100 text-primary-700">
                  <Icon className="size-6" />
                </div>
                <div className="flex-1">
                  <h3 className="text-base font-semibold tracking-tight text-foreground md:text-lg">{title}</h3>
                  <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                    {bullets.map((b) => (
                      <li key={b} className="flex items-start gap-2 text-sm text-muted-foreground">
                        <Check className="mt-0.5 size-4 shrink-0 text-primary-600" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                  <Link
                    href="#features"
                    className="group mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-primary-700 hover:text-primary-900"
                  >
                    Learn more
                    <ChevronRight className="size-4 transition-transform group-hover:translate-x-1" />
                  </Link>
                </div>
              </div>
            </motion.article>
          ))}
        </div>
      </div>
    </section>
  );
}

function HowItWorks() {
  return (
    <section className="bg-background-subtle py-24">
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div {...fadeUp} className="mx-auto max-w-2xl text-center">
          <p className="text-[12px] font-medium uppercase tracking-[0.1em] text-primary-700">
            How it works
          </p>
          <h2 className="mt-3 text-balance text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            From signup to live in three steps.
          </h2>
        </motion.div>
        <motion.ol
          initial="initial"
          whileInView="animate"
          viewport={{ once: true, margin: "-100px" }}
          variants={stagger}
          className="relative mt-14 grid gap-12 md:grid-cols-3"
        >
          {/* Dashed connector line — desktop only. */}
          <span
            aria-hidden
            className="pointer-events-none absolute left-0 right-0 top-10 hidden border-t-2 border-dashed border-primary-200 md:block"
          />
          {STEPS.map((s) => (
            <motion.li key={s.n} variants={staggerItem} className="relative">
              <div className="relative inline-block bg-background-subtle pr-3 text-5xl font-bold leading-none tracking-tight text-primary-600/30 md:text-6xl">
                {s.n}
              </div>
              <h3 className="mt-3 text-base font-semibold tracking-tight text-foreground md:text-lg">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
            </motion.li>
          ))}
        </motion.ol>
      </div>
    </section>
  );
}

function PricingTeaser() {
  return (
    <section id="pricing" className="bg-background py-24">
      <div className="mx-auto w-full max-w-3xl px-4 sm:px-6 lg:px-8">
        <motion.div
          {...fadeUp}
          className="rounded-2xl border-2 border-accent bg-card p-10 text-center shadow-[0_8px_30px_-18px_rgba(168,153,104,0.5)]"
        >
          <p className="text-[12px] font-medium uppercase tracking-[0.1em] text-primary-700">
            Pricing
          </p>
          <h2 className="mt-3 text-balance text-xl font-semibold tracking-tight text-foreground md:text-2xl">
            Free 14-day trial.
          </h2>
          <p className="mt-4 text-sm text-muted-foreground">
            Final pricing announced soon — currently in private beta with select institutions.
            Talk to us for early access and a custom rollout plan.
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
  );
}

function Testimonial() {
  const reduced = useReducedMotion();
  return (
    <section className="bg-background py-20">
      <div className="mx-auto w-full max-w-4xl px-4 sm:px-6 lg:px-8">
        <motion.figure
          {...fadeUp}
          animate={
            reduced
              ? undefined
              : {
                  scale: [1, 1.005, 1],
                  transition: { duration: 4, repeat: Infinity, ease: "easeInOut" },
                }
          }
          className="rounded-2xl border border-border-soft bg-primary-50/60 p-10 shadow-[0_18px_40px_-22px_rgba(20,26,16,0.18)]"
        >
          <blockquote className="text-balance text-base leading-relaxed text-foreground md:text-lg">
            “We're working with 2 design partners — a school and a college — to make Knewtons
            exactly right for Pakistani institutions. Their feedback shapes every release.”
          </blockquote>
          <figcaption className="mt-6 text-sm text-muted-foreground">
            — Knewtons team, 2026
          </figcaption>
        </motion.figure>
      </div>
    </section>
  );
}

function ClosingCTA() {
  return (
    <section
      id="contact"
      className="relative overflow-hidden bg-primary-700 py-24 text-[#f0ead8]"
    >
      <GoldParticles count={7} />
      <motion.div
        {...fadeUp}
        className="relative z-10 mx-auto w-full max-w-4xl px-4 text-center sm:px-6 lg:px-8"
      >
        <h2 className="text-balance text-2xl font-bold leading-tight tracking-tight md:text-4xl">
          Stop drowning in paperwork.
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-base text-[#f0ead8]/85 md:text-lg">
          Start running your institution like it's 2026.
        </p>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          <Link href="/sign-up">
            <Button size="lg" variant="action">
              Start free trial
              <ArrowRight className="size-4" />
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
      <div className="mx-auto mt-10 flex w-full max-w-7xl flex-wrap items-center justify-between gap-3 border-t border-[#f0ead8]/10 px-4 pt-6 text-xs text-[#f0ead8]/50 sm:px-6 lg:px-8">
        <span>© {new Date().getFullYear()} Knewtons.</span>
        <span>
          Built in Pakistan with care <span aria-label="Pakistan flag">🇵🇰</span>
        </span>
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
      <h4 className="text-sm font-semibold tracking-tight text-[#f0ead8]">{title}</h4>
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

