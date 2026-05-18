// Stylized Knewtons dashboard preview for the marketing hero. Not a
// pixel-perfect copy of the real shell — a conversion-focused vignette
// showing the three jobs Pakistani admins care about (fees, attendance,
// reminders) with light orchestration to draw the eye. Respects
// prefers-reduced-motion: animations skipped, end state rendered.
"use client";
import * as React from "react";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type Variants,
} from "framer-motion";
import { Check } from "lucide-react";

// Pakistani lakh-style separator: 128500 → "1,28,500".
function formatLakh(n: number): string {
  const s = String(n);
  if (s.length <= 3) return s;
  const last3 = s.slice(-3);
  const rest = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `${rest},${last3}`;
}

function useCountUp(target: number, durationMs: number, enabled: boolean) {
  const [value, setValue] = React.useState<number>(enabled ? 0 : target);
  React.useEffect(() => {
    if (!enabled) {
      setValue(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(target * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, durationMs, enabled]);
  return value;
}

const BARS: { day: string; pct: number }[] = [
  { day: "M", pct: 62 },
  { day: "T", pct: 78 },
  { day: "W", pct: 54 },
  { day: "T", pct: 88 },
  { day: "F", pct: 95 },
  { day: "S", pct: 72 },
  { day: "S", pct: 42 },
];

type Tone = "amber" | "green" | "red";

const RECENT: { name: string; grade: string; amount: string; status: string; tone: Tone }[] = [
  { name: "Ali Raza", grade: "Grade 7-A", amount: "Rs 13,800", status: "Pending", tone: "amber" },
  { name: "Fatima Khan", grade: "Grade 9", amount: "Rs 18,500", status: "Paid", tone: "green" },
  { name: "Muhammad Ahmad", grade: "Grade 5", amount: "Rs 9,200", status: "Paid", tone: "green" },
  { name: "Sara Hassan", grade: "Grade 11 Pre-Med", amount: "Rs 22,000", status: "Overdue", tone: "red" },
];

const TONE_PILL: Record<Tone, string> = {
  amber: "bg-amber-50 text-amber-700 ring-amber-200",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  red: "bg-rose-50 text-rose-700 ring-rose-200",
};

const containerVariants: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.08, delayChildren: 0.05 } },
};

const cardVariants: Variants = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.16, 1, 0.3, 1] } },
};

export function AnimatedDashboardPreview() {
  const reduced = useReducedMotion();
  const animate = !reduced;
  const collection = useCountUp(128500, 1500, animate);
  const students = useCountUp(1247, 1500, animate);
  const pending = useCountUp(38, 1500, animate);

  // 4s loop for the floating "3 vouchers generated" toast — half visible,
  // half hidden so the mock feels live without being noisy.
  const [pingVisible, setPingVisible] = React.useState(true);
  React.useEffect(() => {
    if (!animate) return;
    const id = window.setInterval(() => setPingVisible((v) => !v), 4000);
    return () => window.clearInterval(id);
  }, [animate]);

  return (
    <motion.div
      whileHover={animate ? { y: -4 } : undefined}
      transition={{ type: "spring", stiffness: 260, damping: 24 }}
      className="group/preview relative w-full"
    >
      <AnimatePresence>
        {(reduced || pingVisible) && (
          <motion.div
            initial={animate ? { opacity: 0, y: -8, scale: 0.96 } : false}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={animate ? { opacity: 0, y: -8, scale: 0.96 } : undefined}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="absolute -top-3 right-2 z-20 flex items-center gap-2 rounded-xl bg-white px-3 py-2 shadow-[0_14px_36px_-12px_rgba(30,27,75,0.28)] ring-1 ring-primary-100"
          >
            <span className="grid size-7 place-items-center rounded-full bg-emerald-50">
              <Check className="size-4 text-emerald-600" />
            </span>
            <div className="text-left">
              <p className="text-xs font-semibold text-gray-900">3 vouchers generated</p>
              <p className="text-[10px] text-gray-500">Grade 9 · just now</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.div
        initial={animate ? "hidden" : false}
        animate="show"
        variants={containerVariants}
        className="rounded-2xl bg-white p-4 shadow-[0_20px_50px_-22px_rgba(30,27,75,0.25)] ring-1 ring-gray-100 transition-shadow duration-200 group-hover/preview:shadow-[0_32px_80px_-24px_rgba(30,27,75,0.35)] sm:p-5"
      >
        <motion.div
          variants={cardVariants}
          className="flex flex-wrap items-center gap-1.5 border-b border-gray-100 pb-3 sm:gap-2"
        >
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 px-2.5 py-1 text-[11px] font-semibold text-primary-700 ring-1 ring-inset ring-primary-100">
            Beaconhouse — Lahore
          </span>
          {["Generate vouchers", "Mark attendance", "Send reminders"].map((t) => (
            <span
              key={t}
              className="rounded-full bg-gray-50 px-2 py-1 text-[10px] font-medium text-gray-600 ring-1 ring-inset ring-gray-100"
            >
              {t}
            </span>
          ))}
        </motion.div>

        <div className="mt-3 grid grid-cols-3 gap-2 sm:gap-3">
          <StatCard
            label="TODAY'S COLLECTION"
            value={`Rs ${formatLakh(collection)}`}
            pill="+12%"
            tone="green"
          />
          <StatCard
            label="ACTIVE STUDENTS"
            value={students.toLocaleString()}
          />
          <StatCard
            label="VOUCHERS PENDING"
            value={String(pending)}
            pill="Today"
            tone="amber"
          />
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <motion.div variants={cardVariants} className="rounded-xl bg-gray-50 p-3">
            <div className="flex items-end gap-1.5">
              {BARS.map((b, i) => (
                <div
                  key={`${b.day}-${i}`}
                  className="group/bar flex flex-1 flex-col items-stretch"
                >
                  <div className="flex h-20 items-end">
                    <motion.div
                      initial={animate ? { height: "0%" } : false}
                      animate={{ height: `${b.pct}%` }}
                      transition={{
                        duration: 0.8,
                        delay: 0.4 + i * 0.06,
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      className="w-full rounded-t-sm bg-gradient-to-t from-primary-600 to-primary-400 transition-colors duration-200 group-hover/bar:from-primary-500 group-hover/bar:to-primary-300"
                    />
                  </div>
                  <span className="mt-1.5 text-center text-[9px] font-medium text-gray-400 transition-colors duration-150 group-hover/bar:font-semibold group-hover/bar:text-primary-700">
                    {b.day}
                  </span>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[11px] font-medium text-gray-600">
              <span className="font-semibold text-primary-700">87% collected</span>{" "}
              · target Rs 1,50,000
            </p>
          </motion.div>

          <motion.div variants={cardVariants} className="rounded-xl p-3 ring-1 ring-gray-100">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">
              Recent vouchers
            </p>
            <ul className="mt-2 space-y-0.5">
              {RECENT.map((r) => (
                <li
                  key={r.name}
                  className="-mx-1.5 flex items-center justify-between gap-2 rounded-md px-1.5 py-1 transition-colors duration-150 hover:bg-primary-50/60"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11px] font-medium text-gray-900">
                      {r.name}
                    </p>
                    <p className="truncate text-[10px] text-gray-500">
                      {r.grade} · {r.amount}
                    </p>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center rounded-full px-1.5 py-0.5 text-[9px] font-semibold ring-1 ring-inset ${TONE_PILL[r.tone]}`}
                  >
                    {r.status}
                  </span>
                </li>
              ))}
            </ul>
          </motion.div>
        </div>
      </motion.div>
    </motion.div>
  );
}

function StatCard({
  label,
  value,
  pill,
  tone,
}: {
  label: string;
  value: string;
  pill?: string;
  tone?: "green" | "amber";
}) {
  return (
    <motion.div
      variants={cardVariants}
      className="rounded-xl p-2.5 ring-1 ring-gray-100 transition-all duration-150 hover:bg-primary-50/40 hover:ring-primary-100 sm:p-3"
    >
      <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-500">
        {label}
      </p>
      <p className="mt-1 text-sm font-bold tabular-nums text-gray-900 sm:text-base">
        {value}
      </p>
      {pill && (
        <span
          className={`mt-1 inline-flex items-center rounded-full px-1.5 py-0.5 text-[9px] font-semibold ring-1 ring-inset ${
            tone === "green"
              ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
              : "bg-amber-50 text-amber-700 ring-amber-200"
          }`}
        >
          {pill}
        </span>
      )}
    </motion.div>
  );
}
