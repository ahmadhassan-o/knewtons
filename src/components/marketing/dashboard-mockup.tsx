// Hero dashboard mockup. Three mini stat cards, a fee-collection bar chart
// whose bars animate on scroll, a "recent vouchers" list whose rows slide in,
// and a floating notification card with a pulsing moss dot. Pure SVG-free —
// composed from divs so the inner motion is a real React tree, not <rect>s.
"use client";
import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { stagger, staggerItem } from "@/lib/motion";

const STAT_CARDS = [
  { label: "Fees collected", value: "Rs 8.4L", trend: "+12%" },
  { label: "Active students", value: "1,248", trend: "+3" },
  { label: "Vouchers", value: "420", trend: "today" },
];

const BAR_HEIGHTS = [38, 64, 48, 84, 60, 96, 72]; // %, sums look natural
const DAY_LABELS = ["M", "T", "W", "T", "F", "S", "S"];

const RECENT_VOUCHERS = [
  { name: "Ali Raza", grade: "Grade 7", amount: "Rs 12,500", paid: true },
  { name: "Hira Khan", grade: "Grade 5", amount: "Rs 9,800", paid: true },
  { name: "Bilal Ahmed", grade: "Grade 9", amount: "Rs 14,200", paid: false },
  { name: "Sana Iqbal", grade: "Grade 6", amount: "Rs 11,100", paid: true },
];

export function DashboardMockup({ className }: { className?: string }) {
  const reduced = useReducedMotion();

  return (
    <div
      className={className}
      style={{
        perspective: "1500px",
      }}
    >
      <motion.div
        initial={reduced ? { opacity: 1 } : { opacity: 0, y: 20, rotateY: 0 }}
        whileInView={
          reduced
            ? { opacity: 1 }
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

        {/* Card frame */}
        <div className="overflow-hidden rounded-2xl border border-border-soft bg-card shadow-[0_30px_60px_-30px_rgba(20,26,16,0.35)]">
          {/* Faux window chrome */}
          <div className="flex items-center justify-between border-b border-border-soft bg-background-subtle px-4 py-2.5">
            <div className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-danger/60" />
              <span className="size-2.5 rounded-full bg-warning/60" />
              <span className="size-2.5 rounded-full bg-success/60" />
            </div>
            <span className="font-mono text-[10px] text-tertiary-foreground">
              dashboard.knewtons.pk
            </span>
            <span className="size-3" />
          </div>

          <div className="grid grid-cols-12 gap-4 p-4">
            {/* Stat row */}
            <motion.div
              variants={stagger}
              initial="initial"
              whileInView="animate"
              viewport={{ once: true, margin: "-50px" }}
              className="col-span-12 grid grid-cols-3 gap-3"
            >
              {STAT_CARDS.map((s) => (
                <motion.div
                  key={s.label}
                  variants={staggerItem}
                  className="relative rounded-lg border border-border-soft bg-card p-3"
                >
                  <div className="text-[9px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                    {s.label}
                  </div>
                  <div className="mt-1 text-lg font-semibold tabular-nums text-foreground">
                    {s.value}
                  </div>
                  <span className="absolute right-2.5 top-2.5 rounded-full bg-success-bg px-1.5 py-px text-[9px] font-medium text-success-fg">
                    {s.trend}
                  </span>
                </motion.div>
              ))}
            </motion.div>

            {/* Chart */}
            <div className="col-span-7 rounded-lg border border-border-soft bg-card p-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold text-foreground">Fee collection</div>
                  <div className="text-[10px] text-tertiary-foreground">This week</div>
                </div>
                <span className="rounded-full bg-primary-100 px-2 py-0.5 text-[10px] font-medium text-primary-700">
                  +24% vs last
                </span>
              </div>
              <div className="mt-4 flex h-28 items-end gap-2">
                {BAR_HEIGHTS.map((h, i) => (
                  <motion.div
                    key={i}
                    initial={reduced ? { height: `${h}%` } : { height: 0 }}
                    whileInView={{ height: `${h}%` }}
                    viewport={{ once: true, margin: "-50px" }}
                    transition={{
                      duration: 0.6,
                      delay: 0.3 + i * 0.06,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    className="flex-1 rounded-md bg-gradient-to-t from-primary-700 to-primary-500"
                  />
                ))}
              </div>
              <div className="mt-2 flex gap-2">
                {DAY_LABELS.map((d, i) => (
                  <span
                    key={i}
                    className="flex-1 text-center text-[9px] text-tertiary-foreground"
                  >
                    {d}
                  </span>
                ))}
              </div>
            </div>

            {/* Recent vouchers list */}
            <div className="col-span-5 rounded-lg border border-border-soft bg-card p-4">
              <div className="mb-2 flex items-center justify-between">
                <div className="text-xs font-semibold text-foreground">Recent vouchers</div>
                <span className="text-[10px] text-tertiary-foreground">today</span>
              </div>
              <motion.ul
                variants={stagger}
                initial="initial"
                whileInView="animate"
                viewport={{ once: true, margin: "-50px" }}
                className="space-y-2"
              >
                {RECENT_VOUCHERS.map((v) => (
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
                    className="flex items-center gap-2 rounded-md border border-border-soft px-2 py-1.5"
                  >
                    <span className="grid size-6 place-items-center rounded-full bg-primary-100 text-[9px] font-semibold text-primary-700">
                      {v.name
                        .split(" ")
                        .map((s) => s[0])
                        .slice(0, 2)
                        .join("")}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[11px] font-medium text-foreground">
                        {v.name}
                      </div>
                      <div className="truncate text-[9px] text-tertiary-foreground">
                        {v.grade} · {v.amount}
                      </div>
                    </div>
                    <span
                      className={
                        "rounded-full px-1.5 py-px text-[9px] font-medium " +
                        (v.paid
                          ? "bg-success-bg text-success-fg"
                          : "bg-warning-bg text-warning-fg")
                      }
                    >
                      {v.paid ? "Paid" : "Due"}
                    </span>
                  </motion.li>
                ))}
              </motion.ul>
            </div>
          </div>
        </div>

        {/* Floating notification — moss accent dot pulses. */}
        <motion.div
          initial={reduced ? { opacity: 1 } : { opacity: 0, y: -12, rotate: -2 }}
          whileInView={{ opacity: 1, y: 0, rotate: -2 }}
          viewport={{ once: true, margin: "-50px" }}
          transition={{ duration: 0.5, delay: 1.0, ease: [0.16, 1, 0.3, 1] }}
          className="absolute -right-3 -top-5 z-10 hidden items-center gap-2 rounded-xl border border-border-soft bg-card px-3 py-2 shadow-[0_18px_40px_-22px_rgba(20,26,16,0.45)] sm:flex"
        >
          <span className="relative grid size-6 place-items-center rounded-full bg-success-bg">
            <span className="km-pulse absolute inline-block size-2 rounded-full bg-success" />
          </span>
          <div>
            <div className="text-[11px] font-semibold text-foreground">
              3 vouchers generated
            </div>
            <div className="text-[10px] text-tertiary-foreground">just now</div>
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
}
