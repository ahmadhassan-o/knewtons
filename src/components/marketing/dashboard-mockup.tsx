// Hero dashboard mockup. A realistic crop of a Knewtons institution dashboard
// for a Pakistani school admin: tenant header, three stat cards with PKR
// lakh-formatted numbers, a fee-collection bar chart, a recent-vouchers list
// with Pakistani names + status pills, and a floating "vouchers generated"
// notification with a pulsing moss dot. The whole frame uses a 3D rotateY(-3°)
// tilt + soft shadow so it reads as a screenshot, not a wireframe.
"use client";
import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Check, TrendingUp, ClipboardList, Users } from "lucide-react";
import { AnimatedCounter } from "@/components/marketing/animated-counter";
import { stagger } from "@/lib/motion";

const DAY_LABELS = ["M", "T", "W", "T", "F", "S", "S"];
// Realistic-looking week (Mon-Sun); collections vary, peak Wed/Sat.
const BAR_HEIGHTS = [42, 60, 88, 54, 72, 96, 38]; // % of chart height
const PEAK_VALUE = 145000; // Rs 1,45,000 ≈ 100% bar
const dayValue = (i: number) => Math.round((BAR_HEIGHTS[i] / 100) * PEAK_VALUE);

type Voucher = {
  initials: string;
  name: string;
  klass: string;
  amount: number;
  status: "Paid" | "Pending" | "Overdue";
};

const VOUCHERS: Voucher[] = [
  { initials: "AR", name: "Ali Raza", klass: "Grade 7-A", amount: 13800, status: "Paid" },
  { initials: "FK", name: "Fatima Khan", klass: "Grade 9", amount: 18500, status: "Pending" },
  { initials: "MA", name: "Muhammad Ahmad", klass: "Grade 5", amount: 9200, status: "Paid" },
  { initials: "SH", name: "Sara Hassan", klass: "Grade 11 Pre-Med", amount: 22000, status: "Overdue" },
];

const STATUS_PILL: Record<Voucher["status"], string> = {
  Paid: "bg-success-bg text-success-fg",
  Pending: "bg-warning-bg text-warning-fg",
  Overdue: "bg-danger-bg text-danger-fg",
};

function formatPKR(n: number) {
  return `Rs ${new Intl.NumberFormat("en-IN").format(n)}`;
}

export function DashboardMockup({ className }: { className?: string }) {
  const reduced = useReducedMotion();

  return (
    <div className={className} style={{ perspective: "1500px" }}>
      <motion.div
        initial={reduced ? { opacity: 1 } : { opacity: 0, y: 20 }}
        whileInView={
          reduced
            ? { opacity: 1, rotateY: 0 }
            : { opacity: 1, y: 0, rotateY: -3 }
        }
        viewport={{ once: true, margin: "-50px" }}
        transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
        style={{ transformStyle: "preserve-3d" }}
        className="relative w-full"
      >
        {/* Soft moss halo behind. */}
        <div
          aria-hidden
          className="absolute -inset-6 -z-10 rounded-3xl bg-primary-100/50 blur-2xl"
        />

        {/* Device frame */}
        <div className="overflow-hidden rounded-2xl border border-border-soft bg-card shadow-[0_24px_48px_rgba(61,74,53,0.10)]">
          {/* Top bar — institution + date. Slim, muted. */}
          <div className="flex items-center justify-between border-b border-border-soft bg-background-subtle px-5 py-2.5">
            <div className="flex items-center gap-2">
              <span className="grid size-5 place-items-center rounded-md bg-primary-600 text-[10px] font-bold text-primary-foreground">
                B
              </span>
              <span className="text-xs font-medium text-foreground">
                Beaconhouse <span className="text-tertiary-foreground">— Lahore Branch</span>
              </span>
            </div>
            <span className="text-[11px] text-tertiary-foreground">March 2026</span>
          </div>

          {/* Subtle gold accent dot — kept from the previous mockup. */}
          <span
            aria-hidden
            className="absolute right-5 top-12 size-1.5 rounded-full bg-accent"
          />

          <div className="space-y-4 p-5">
            {/* Stat row */}
            <motion.div
              variants={stagger}
              initial="initial"
              whileInView="animate"
              viewport={{ once: true, margin: "-50px" }}
              className="grid grid-cols-3 gap-3"
            >
              <StatCard
                icon={<TrendingUp className="size-3.5" />}
                label="Today's collection"
                value={
                  <AnimatedCounter
                    to={128500}
                    locale="en-IN"
                    prefix="Rs "
                    duration={1.4}
                  />
                }
                pillClass="bg-success-bg text-success-fg"
                pillText="+12%"
              />
              <StatCard
                icon={<Users className="size-3.5" />}
                label="Active students"
                value={
                  <AnimatedCounter
                    to={1247}
                    locale="en-IN"
                    duration={1.4}
                  />
                }
                pillClass="bg-primary-100 text-primary-700"
                pillText="today"
              />
              <StatCard
                icon={<ClipboardList className="size-3.5" />}
                label="Vouchers pending"
                value={
                  <AnimatedCounter to={38} duration={1.2} />
                }
                pillClass="bg-warning-bg text-warning-fg"
                pillText="action"
              />
            </motion.div>

            <div className="grid grid-cols-12 gap-4">
              {/* Fee collection chart — 60% (7/12) */}
              <div className="col-span-7 rounded-xl border border-border-soft bg-card p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-foreground">
                      Fee collection
                    </div>
                    <div className="text-[10px] text-tertiary-foreground">
                      Last 7 days · Peak Rs {new Intl.NumberFormat("en-IN").format(PEAK_VALUE)}
                    </div>
                  </div>
                  <span className="rounded-full bg-primary-100 px-2 py-0.5 text-[10px] font-medium text-primary-700">
                    +24% vs last week
                  </span>
                </div>

                {/* Chart canvas — bars + faint grid lines. */}
                <div className="relative mt-4 h-32">
                  {/* Grid lines */}
                  <div aria-hidden className="absolute inset-0 flex flex-col justify-between">
                    {[0, 1, 2, 3].map((i) => (
                      <span
                        key={i}
                        className="block h-px w-full bg-border-soft/60"
                      />
                    ))}
                  </div>
                  {/* Bars */}
                  <div className="relative flex h-full items-end gap-2">
                    {BAR_HEIGHTS.map((h, i) => (
                      <div key={i} className="group/bar relative flex-1">
                        <motion.div
                          initial={reduced ? { height: `${h}%` } : { height: 0 }}
                          whileInView={{ height: `${h}%` }}
                          viewport={{ once: true, margin: "-50px" }}
                          transition={{
                            duration: 0.6,
                            delay: 0.3 + i * 0.07,
                            ease: [0.16, 1, 0.3, 1],
                          }}
                          className="w-full rounded-t-md bg-gradient-to-t from-primary-700 to-primary-500"
                        />
                      </div>
                    ))}
                  </div>
                </div>
                <div className="mt-2 flex gap-2">
                  {DAY_LABELS.map((d, i) => (
                    <span
                      key={i}
                      className="flex-1 text-center text-[10px] tabular-nums text-tertiary-foreground"
                      title={`Rs ${new Intl.NumberFormat("en-IN").format(dayValue(i))}`}
                    >
                      {d}
                    </span>
                  ))}
                </div>
              </div>

              {/* Recent vouchers — 40% (5/12) */}
              <div className="col-span-5 rounded-xl border border-border-soft bg-card p-4">
                <div className="mb-2 flex items-center justify-between">
                  <div className="text-xs font-semibold text-foreground">
                    Recent vouchers
                  </div>
                  <span className="text-[10px] text-tertiary-foreground">today</span>
                </div>
                <motion.ul
                  variants={stagger}
                  initial="initial"
                  whileInView="animate"
                  viewport={{ once: true, margin: "-50px" }}
                  className="space-y-2"
                >
                  {VOUCHERS.map((v) => (
                    <motion.li
                      key={v.name}
                      variants={{
                        initial: { opacity: 0, x: 16 },
                        animate: {
                          opacity: 1,
                          x: 0,
                          transition: { duration: 0.4, ease: [0.16, 1, 0.3, 1] },
                        },
                      }}
                      transition={{ delay: 0.08 }}
                      className="relative flex items-center gap-2.5 rounded-lg border border-border-soft px-2.5 py-2"
                    >
                      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary-600 text-[10px] font-semibold text-primary-foreground">
                        {v.initials}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[11px] font-semibold text-foreground">
                          {v.name}
                        </div>
                        <div className="truncate text-[9px] text-tertiary-foreground">
                          {v.klass}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[11px] font-bold tabular-nums text-foreground">
                          {formatPKR(v.amount)}
                        </div>
                      </div>
                      <span
                        className={
                          "absolute -top-1.5 right-2 rounded-full px-1.5 py-px text-[9px] font-medium " +
                          STATUS_PILL[v.status]
                        }
                      >
                        {v.status}
                      </span>
                    </motion.li>
                  ))}
                </motion.ul>
              </div>
            </div>
          </div>
        </div>

        {/* Floating notification — top-right, slight +2° rotation, pulsing dot. */}
        <motion.div
          initial={reduced ? { opacity: 1, rotate: 2 } : { opacity: 0, y: -12, rotate: 6 }}
          whileInView={{ opacity: 1, y: 0, rotate: 2 }}
          viewport={{ once: true, margin: "-50px" }}
          transition={{ duration: 0.5, delay: 1.0, ease: [0.16, 1, 0.3, 1] }}
          className="absolute -right-4 -top-6 z-10 hidden items-center gap-2.5 rounded-xl border border-border-soft bg-card px-3.5 py-2.5 shadow-[0_18px_40px_-22px_rgba(20,26,16,0.45)] sm:flex"
        >
          <span className="grid size-7 place-items-center rounded-full bg-success-bg">
            <Check className="size-3.5 text-success-fg" />
          </span>
          <div>
            <div className="text-[12px] font-semibold leading-tight text-foreground">
              3 vouchers generated
            </div>
            <div className="text-[10px] leading-tight text-tertiary-foreground">
              just now · Grade 9
            </div>
          </div>
          <span className="km-pulse ml-1 inline-block size-1.5 rounded-full bg-primary-600" />
        </motion.div>
      </motion.div>
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  pillClass,
  pillText,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  pillClass: string;
  pillText: string;
}) {
  return (
    <motion.div
      variants={{
        initial: { opacity: 0, y: 8 },
        animate: { opacity: 1, y: 0, transition: { duration: 0.32, ease: [0.16, 1, 0.3, 1] } },
      }}
      className="relative rounded-xl border border-border-soft bg-card p-3"
    >
      <div className="flex items-center gap-1.5 text-[9px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
        <span className="text-primary-600">{icon}</span>
        {label}
      </div>
      <div className="mt-1.5 text-[18px] font-semibold leading-tight tabular-nums text-foreground">
        {value}
      </div>
      <span
        className={
          "absolute right-2.5 top-2.5 rounded-full px-1.5 py-px text-[9px] font-medium " +
          pillClass
        }
      >
        {pillText}
      </span>
    </motion.div>
  );
}
