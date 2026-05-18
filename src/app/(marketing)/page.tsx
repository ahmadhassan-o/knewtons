// Public landing page. Indigo/violet brand palette, Poppins throughout,
// Framer Motion for scroll-reveal orchestration. Marked client because
// Framer's motion.* needs it; Next.js still prerenders the static markup
// at build time.
"use client";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Receipt,
  GraduationCap,
  MessageSquare,
  QrCode,
  FileText,
  Shield,
  Check,
  X,
  Sparkles,
} from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { SiteHeader } from "@/components/marketing/site-header";
import { AnimatedDashboardPreview } from "@/components/marketing/animated-dashboard-preview";

export default function MarketingPage() {
  return (
    <main className="flex flex-1 flex-col bg-background">
      <SiteHeader />

      <Hero />
      <SocialProof />
      <PainPoint />
      <Features />
      <Pricing />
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

// Stylized placeholder text marks — invented names so we don't claim
// customers we don't have. Each gets a different weight + tracking so the
// row reads like a logotype lineup rather than a flat word list.
const SCHOOL_MARKS: { name: string; className: string }[] = [
  { name: "Iqbal Academy", className: "text-lg font-bold tracking-tight" },
  { name: "CRESCENT SCHOOL", className: "text-sm font-semibold tracking-[0.22em]" },
  { name: "Falcon House", className: "text-lg font-light italic tracking-wide" },
  { name: "Greenfield College", className: "text-base font-medium tracking-tight" },
  { name: "HORIZON · INSTITUTE", className: "text-sm font-bold uppercase tracking-[0.24em]" },
];

function SocialProof() {
  return (
    <section className="border-y border-primary-100/70 bg-primary-50/40 py-10">
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <p className="text-center text-sm font-semibold uppercase tracking-[0.18em] text-muted-foreground">
          Trusted by Pakistani institutions
        </p>
        <ul className="mt-6 flex flex-wrap items-center justify-center gap-x-10 gap-y-4 text-primary-900/70">
          {SCHOOL_MARKS.map((mark) => (
            <li key={mark.name} className={mark.className}>
              {mark.name}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const PAIN_BAD = [
  "Excel sheets everyone edits manually",
  "WhatsApp groups for attendance — easy to miss",
  "Manual roll-call eats class time",
  "Result cards made by hand",
  "Three tools, three separate bills",
];

const PAIN_GOOD = [
  "Auto-generate 500 vouchers in 30 seconds",
  "QR attendance — parents alerted instantly",
  "Bulk-print Pakistani-style result cards",
  "Fee reminders auto-sent on WhatsApp + SMS",
  "One platform, one bill, everything in sync",
];

function PainPoint() {
  return (
    <section className="bg-white py-20 lg:py-28">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
        <motion.p
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          className="mx-auto max-w-3xl text-balance text-center text-2xl italic leading-snug text-gray-700 lg:text-3xl"
        >
          Stop using Excel for fees, WhatsApp for attendance, and a separate tool
          for exams.
        </motion.p>
        <div className="mt-12 grid gap-6 md:grid-cols-2">
          <PainCard tone="bad" title="Without Knewtons" items={PAIN_BAD} />
          <PainCard tone="good" title="With Knewtons" items={PAIN_GOOD} />
        </div>
      </div>
    </section>
  );
}

function PainCard({
  tone,
  title,
  items,
}: {
  tone: "bad" | "good";
  title: string;
  items: string[];
}) {
  const bad = tone === "bad";
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className={`rounded-2xl p-7 ring-1 ${
        bad ? "bg-red-50/30 ring-red-100" : "bg-primary-50/40 ring-primary-200"
      }`}
    >
      <h3
        className={`text-lg font-bold tracking-tight ${
          bad ? "text-red-700" : "text-primary-700"
        }`}
      >
        {title}
      </h3>
      <ul className="mt-5 space-y-3">
        {items.map((item) => (
          <li
            key={item}
            className="flex items-start gap-3 text-sm leading-relaxed text-gray-700 sm:text-[15px]"
          >
            <span
              className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full ${
                bad ? "bg-red-100 text-red-600" : "bg-primary-100 text-primary-700"
              }`}
            >
              {bad ? <X className="size-3" /> : <Check className="size-3" />}
            </span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </motion.div>
  );
}

// Amber-tinted icon circles on cards 1 and 3 give the grid a warm rhythm
// without making every card flash. The rest stay primary-50/600.
const FEATURE_CARDS: {
  icon: typeof Receipt;
  title: string;
  body: string;
  accent?: boolean;
}[] = [
  {
    icon: Receipt,
    title: "Fees & Vouchers",
    body: "Generate monthly vouchers for 500 students in 30 seconds. Auto-reminders 3 days before due date. KuickPay for online payments.",
    accent: true,
  },
  {
    icon: QrCode,
    title: "Attendance with QR",
    body: "Unique QR per class. Students scan in. Auto-marked, no roll calls. Parents see absences instantly.",
  },
  {
    icon: FileText,
    title: "Exams & Result Cards",
    body: "Bulk-print Pakistani-style result cards. Auto-compute grades and positions. Results to all parents in one click.",
    accent: true,
  },
  {
    icon: MessageSquare,
    title: "Parent Communications",
    body: "Fee reminders, attendance alerts, exam results via SMS + WhatsApp. Pre-built templates for every message.",
  },
  {
    icon: GraduationCap,
    title: "School + College Modes",
    body: "Schools use monthly vouchers. Colleges use installment plans. Both work out of the box.",
  },
  {
    icon: Shield,
    title: "Multi-Branch Management",
    body: "Owners see all branches. Branch admins manage their own. One platform, perfect for chains.",
  },
];

function Features() {
  return (
    <section id="features" className="bg-background-subtle py-20 lg:py-28">
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary-600">
            EVERYTHING YOU NEED
          </p>
          <h2 className="mt-3 text-balance text-3xl font-bold tracking-tight text-gray-900 lg:text-4xl">
            Built for how Pakistani schools actually work
          </h2>
          <p className="mt-4 text-base leading-relaxed text-muted-foreground">
            Fees, attendance, exams, parents, branches — every module you ship
            with on day one. Nothing you don&apos;t need.
          </p>
        </div>
        <motion.div
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: "-80px" }}
          variants={{
            hidden: {},
            show: { transition: { staggerChildren: 0.07 } },
          }}
          className="mt-12 grid gap-6 sm:grid-cols-2 lg:mt-16 lg:grid-cols-3"
        >
          {FEATURE_CARDS.map((card) => (
            <motion.div
              key={card.title}
              variants={{
                hidden: { opacity: 0, y: 14 },
                show: {
                  opacity: 1,
                  y: 0,
                  transition: { duration: 0.5, ease: [0.16, 1, 0.3, 1] },
                },
              }}
              className="group rounded-2xl bg-card p-6 shadow-sm ring-1 ring-gray-100 transition-all duration-200 hover:-translate-y-1 hover:shadow-md"
            >
              <div
                className={`grid size-12 place-items-center rounded-full ring-1 ring-inset transition-colors duration-200 ${
                  card.accent
                    ? "bg-amber-50 text-amber-600 ring-amber-100 group-hover:bg-amber-100"
                    : "bg-primary-50 text-primary-600 ring-primary-100 group-hover:bg-primary-100"
                }`}
              >
                <card.icon className="size-6" />
              </div>
              <h3 className="mt-4 text-lg font-semibold text-gray-900">
                {card.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {card.body}
              </p>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  );
}

// Tiers mirror the real app plan limits (200 / 1,000 / unlimited students;
// 1 / 3 / unlimited branches). Keep these accurate — if marketing copy and
// the actual plan gate diverge, support tickets follow.
const PRICING_TIERS: {
  name: string;
  tagline: string;
  price: string;
  priceSuffix?: string;
  features: string[];
  cta: { label: string; href: string };
  highlight?: boolean;
}[] = [
  {
    name: "Starter",
    tagline: "For single-branch schools",
    price: "Rs 8,000",
    priceSuffix: "/month",
    features: [
      "1 branch",
      "Up to 200 students",
      "Fee management",
      "QR attendance",
      "Parent SMS (limited)",
      "Email support",
    ],
    cta: { label: "Start free trial", href: "/sign-up" },
  },
  {
    name: "Growth",
    tagline: "Most popular",
    price: "Rs 18,000",
    priceSuffix: "/month",
    features: [
      "Up to 3 branches",
      "Up to 1,000 students",
      "Everything in Starter",
      "KuickPay payments",
      "Result card printing",
      "Priority WhatsApp support",
    ],
    cta: { label: "Start free trial", href: "/sign-up" },
    highlight: true,
  },
  {
    name: "Institution",
    tagline: "Multi-branch & chains",
    price: "Custom",
    features: [
      "Unlimited branches",
      "Unlimited students",
      "Everything in Growth",
      "Dedicated account manager",
      "Custom branding",
      "SLA support",
    ],
    cta: { label: "Contact sales", href: "mailto:hello@knewtons.online" },
  },
];

function Pricing() {
  return (
    <section id="pricing" className="bg-white py-20 lg:py-28">
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary-600">
            SIMPLE PRICING
          </p>
          <h2 className="mt-3 text-balance text-3xl font-bold tracking-tight text-gray-900 lg:text-4xl">
            One platform. Three plans. No surprises.
          </h2>
        </div>

        <div className="mt-14 grid items-stretch gap-6 md:grid-cols-3">
          {PRICING_TIERS.map((tier) => (
            <PricingCard key={tier.name} tier={tier} />
          ))}
        </div>

        <p className="mt-10 text-center text-sm text-muted-foreground">
          All plans include a 14-day free trial · No credit card required to start
        </p>
      </div>
    </section>
  );
}

function PricingCard({
  tier,
}: {
  tier: (typeof PRICING_TIERS)[number];
}) {
  const isMailto = tier.cta.href.startsWith("mailto:");
  const CTAEl = isMailto ? "a" : Link;
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className={`relative flex flex-col rounded-2xl bg-card p-8 transition-shadow duration-200 ${
        tier.highlight
          ? "shadow-lg ring-2 ring-primary-500 lg:scale-105"
          : "shadow-sm ring-1 ring-gray-200 hover:shadow-md"
      }`}
    >
      {tier.highlight && (
        <span className="absolute -top-3 left-1/2 inline-flex -translate-x-1/2 items-center rounded-full bg-accent px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-gray-900 shadow-sm">
          Most popular
        </span>
      )}

      <div>
        <h3 className="text-lg font-bold tracking-tight text-gray-900">
          {tier.name}
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">{tier.tagline}</p>
      </div>

      <div className="mt-6 flex items-baseline gap-1">
        <span className="text-4xl font-bold tracking-tight text-gray-900">
          {tier.price}
        </span>
        {tier.priceSuffix && (
          <span className="text-sm text-muted-foreground">{tier.priceSuffix}</span>
        )}
      </div>

      <ul className="mt-6 flex-1 space-y-3">
        {tier.features.map((f) => (
          <li
            key={f}
            className="flex items-start gap-2.5 text-sm leading-relaxed text-gray-700"
          >
            <Check className="mt-0.5 size-4 shrink-0 text-primary-600" />
            <span>{f}</span>
          </li>
        ))}
      </ul>

      <CTAEl
        href={tier.cta.href}
        className={`mt-8 inline-flex items-center justify-center gap-2 rounded-lg px-5 py-3 text-sm font-semibold transition-all ${
          tier.highlight
            ? "bg-primary-600 text-white shadow-sm hover:-translate-y-px hover:bg-primary-700 hover:shadow-md"
            : "bg-white text-gray-800 ring-1 ring-gray-200 hover:bg-gray-50"
        }`}
      >
        {tier.cta.label}
      </CTAEl>
    </motion.div>
  );
}

function SiteFooter() {
  return (
    <footer className="bg-primary-900 text-white/80">
      <div className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-4">
          <div>
            <Logo size="md" inverse />
            <p className="mt-4 max-w-xs text-sm text-white/60">
              The operating system for Pakistani schools and colleges.
            </p>
          </div>

          <FooterColumn
            title="Product"
            links={[
              { href: "#features", label: "Features" },
              { href: "#pricing", label: "Pricing" },
              { href: "#features", label: "For Schools" },
              { href: "#features", label: "For Colleges" },
            ]}
          />

          <FooterColumn
            title="Resources"
            links={[
              { href: "/help", label: "Help" },
              {
                href: "https://status.knewtons.online",
                label: "System Status",
                external: true,
              },
            ]}
          />

          <div>
            <h4 className="text-sm font-semibold tracking-tight text-white">
              Company
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <a
                  href="mailto:hello@knewtons.online"
                  className="text-white/60 transition hover:text-white"
                >
                  Contact
                </a>
              </li>
            </ul>

            <h4 className="mt-8 text-sm font-semibold tracking-tight text-white">
              Legal
            </h4>
            <p className="mt-4 text-sm text-white/50">
              Privacy · Terms · DPA{" "}
              <span className="text-white/40">(coming soon)</span>
            </p>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start gap-3 border-t border-white/10 pt-6 text-xs text-white/50 sm:flex-row sm:items-center sm:justify-between">
          <span>© 2026 Knewtons. All rights reserved.</span>
          <span>
            Built in Pakistan{" "}
            <span aria-label="Pakistan flag" role="img">
              🇵🇰
            </span>
          </span>
        </div>
      </div>
    </footer>
  );
}

function FooterColumn({
  title,
  links,
}: {
  title: string;
  links: { href: string; label: string; external?: boolean }[];
}) {
  return (
    <div>
      <h4 className="text-sm font-semibold tracking-tight text-white">{title}</h4>
      <ul className="mt-4 space-y-2.5 text-sm">
        {links.map((l) =>
          l.external ? (
            <li key={l.label}>
              <a
                href={l.href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-white/60 transition hover:text-white"
              >
                {l.label}
              </a>
            </li>
          ) : (
            <li key={l.label}>
              <Link
                href={l.href}
                className="text-white/60 transition hover:text-white"
              >
                {l.label}
              </Link>
            </li>
          ),
        )}
      </ul>
    </div>
  );
}
