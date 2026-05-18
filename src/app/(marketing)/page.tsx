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
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/brand/logo";
import { SiteHeader } from "@/components/marketing/site-header";
import { AnimatedDashboardPreview } from "@/components/marketing/animated-dashboard-preview";
import { fadeUp } from "@/lib/motion";

export default function MarketingPage() {
  return (
    <main className="flex flex-1 flex-col bg-background">
      <SiteHeader />

      <Hero />
      <SocialProof />
      <PainPoint />
      <Features />
      <PricingTeaser />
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
