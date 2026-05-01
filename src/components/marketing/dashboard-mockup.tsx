// Hero dashboard mockup — a real running tenant dashboard, not a screenshot.
// Continuous micro-activity throughout: voucher list streams (Pending → Paid →
// swap a fresh Pending in at top), chart bars nudge every 6s, the active-
// students counter ticks every 8s, the floating notification cycles every
// 12s and expands into a macOS-style stack on click. All live behaviour is
// gated by useReducedMotion — frozen at the at-rest state when the user
// prefers reduced motion.
"use client";
import * as React from "react";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Bell,
  Check,
  ChevronDown,
  Plus,
  Receipt,
  Send,
  ClipboardCheck,
  TrendingUp,
  Users,
  ClipboardList,
  Star,
  X,
  MessageSquare,
} from "lucide-react";
import { AnimatedCounter } from "@/components/marketing/animated-counter";

// Pakistani lakh formatter ("en-IN" → 1,28,500). Used for stat cards, the
// chart hover tooltip, and voucher amounts.
const fmtIN = new Intl.NumberFormat("en-IN");
const formatPKR = (n: number) => `Rs ${fmtIN.format(n)}`;

// ── Chart ────────────────────────────────────────────────────────────────────
const DAY_LABELS = ["M", "T", "W", "T", "F", "S", "S"] as const;
const DAY_FULL = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const CHART_HEIGHT = 120; // px — bar canvas height (h-[120px] equivalent).
const PEAK = 145000; // Rs 1,45,000 ≈ tallest bar.
// Deterministic initial bar heights (in px). Range 30–95 per spec.
const INITIAL_BARS_PX = [44, 64, 92, 56, 76, 95, 38];
const dayValueFromPx = (px: number) => Math.round((px / CHART_HEIGHT) * PEAK);

// ── Vouchers ─────────────────────────────────────────────────────────────────
type VoucherStatus = "Pending" | "Paid" | "Overdue";
type Voucher = {
  id: string;
  initials: string;
  name: string;
  klass: string;
  amount: number;
  status: VoucherStatus;
  ref: string;
};

const INITIAL_VOUCHERS: Voucher[] = [
  // Top row Pending so the live morph plays on first view.
  { id: "v-ar", initials: "AR", name: "Ali Raza", klass: "Grade 7-A", amount: 13800, status: "Pending", ref: "VR-2403-1284" },
  { id: "v-fk", initials: "FK", name: "Fatima Khan", klass: "Grade 9", amount: 18500, status: "Paid", ref: "VR-2403-1283" },
  { id: "v-ma", initials: "MA", name: "Muhammad Ahmad", klass: "Grade 5", amount: 9200, status: "Paid", ref: "VR-2403-1282" },
  { id: "v-sh", initials: "SH", name: "Sara Hassan", klass: "Grade 11 Pre-Med", amount: 22000, status: "Overdue", ref: "VR-2403-1281" },
];

const VOUCHER_QUEUE: Omit<Voucher, "id">[] = [
  { initials: "HK", name: "Hira Khan", klass: "Grade 8-B", amount: 14200, status: "Pending", ref: "VR-2403-1285" },
  { initials: "BA", name: "Bilal Ahmed", klass: "Grade 10", amount: 17500, status: "Pending", ref: "VR-2403-1286" },
  { initials: "ZA", name: "Zainab Akhtar", klass: "Grade 6-A", amount: 11000, status: "Pending", ref: "VR-2403-1287" },
  { initials: "OF", name: "Omar Farooq", klass: "Grade 12 Pre-Eng", amount: 24500, status: "Pending", ref: "VR-2403-1288" },
  { initials: "NS", name: "Nida Saleem", klass: "Grade 4", amount: 8500, status: "Pending", ref: "VR-2403-1289" },
];

// ── Notifications ────────────────────────────────────────────────────────────
type Notif = {
  icon: "check" | "star" | "msg";
  title: string;
  sub: string;
  time: string;
};
const NOTIFICATIONS: Notif[] = [
  { icon: "check", title: "3 vouchers generated", sub: "Grade 9", time: "just now" },
  { icon: "check", title: "5 attendances marked", sub: "Grade 7-A", time: "2m ago" },
  { icon: "check", title: "Fee paid: Ali Raza", sub: "Rs 13,800", time: "4m ago" },
  { icon: "star", title: "1 new admission inquiry", sub: "Grade 6", time: "7m ago" },
  { icon: "msg", title: "WhatsApp sent to 42 parents", sub: "Fee reminders", time: "12m ago" },
];

// ── Quick actions ────────────────────────────────────────────────────────────
type QuickAction = {
  label: string;
  tone: "moss" | "oat" | "ghost";
  icon: React.ReactNode;
};
const ACTIONS: QuickAction[] = [
  { label: "Generate vouchers", tone: "moss", icon: <Receipt className="size-3.5" /> },
  { label: "Mark attendance", tone: "oat", icon: <ClipboardCheck className="size-3.5" /> },
  { label: "Send reminders", tone: "oat", icon: <Send className="size-3.5" /> },
  { label: "Add", tone: "ghost", icon: <Plus className="size-3.5" /> },
];

const STATUS_PILL: Record<VoucherStatus, string> = {
  Paid: "bg-success-bg text-success-fg",
  Pending: "bg-warning-bg text-warning-fg",
  Overdue: "bg-danger-bg text-danger-fg",
};

// =============================================================================
export function DashboardMockup({ className }: { className?: string }) {
  const reduced = useReducedMotion();

  return (
    <div className={className} style={{ perspective: "1500px" }}>
      <motion.div
        initial={reduced ? { opacity: 1 } : { opacity: 0, y: 20 }}
        whileInView={reduced ? { opacity: 1, rotateY: 0 } : { opacity: 1, y: 0, rotateY: -3 }}
        viewport={{ once: true, margin: "-50px" }}
        transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
        style={{ transformStyle: "preserve-3d" }}
        className="relative w-full"
      >
        {/* Soft moss halo behind. */}
        <div aria-hidden className="absolute -inset-6 -z-10 rounded-3xl bg-primary-100/50 blur-2xl" />

        {/* Device frame */}
        <div className="relative overflow-hidden rounded-2xl border border-border-soft bg-card shadow-[0_24px_48px_rgba(61,74,53,0.10)]">
          {/* "Live" dot top-right of the frame. */}
          <div className="absolute right-4 top-3 z-10 flex items-center gap-1.5">
            <span className="relative inline-flex">
              <span className="km-pulse absolute inline-block size-2 rounded-full bg-success" />
              <span className="inline-block size-2 rounded-full bg-success" />
            </span>
            <span className="text-[10px] font-medium text-success-fg">Live</span>
          </div>

          <MiniHeader />
          <div className="space-y-3 p-4">
            <QuickActions />
            <StatRow reduced={!!reduced} />
            <div className="grid grid-cols-12 gap-3">
              <FeeChart reduced={!!reduced} />
              <VouchersList reduced={!!reduced} />
            </div>
          </div>
        </div>

        {/* Floating notification — outside the frame, top-right. */}
        <FloatingNotification reduced={!!reduced} />
      </motion.div>
    </div>
  );
}

// ─── Mini header ─────────────────────────────────────────────────────────────
function MiniHeader() {
  return (
    <div className="flex items-center justify-between border-b border-border-soft bg-background-subtle px-4 py-2">
      <button
        type="button"
        className="group/inst flex items-center gap-2 rounded-md px-1 py-0.5 hover:bg-primary-50"
      >
        <span className="grid size-5 place-items-center rounded-md bg-primary-600 text-[10px] font-bold text-primary-foreground">
          B
        </span>
        <span className="text-xs font-medium text-foreground">
          Beaconhouse <span className="text-tertiary-foreground">— Lahore</span>
        </span>
        <ChevronDown className="size-3 text-tertiary-foreground transition-transform group-hover/inst:translate-y-px" />
      </button>
      <div className="flex items-center gap-3">
        <span className="text-[11px] text-tertiary-foreground">Mar 2026</span>
        <button
          type="button"
          aria-label="3 unread notifications"
          className="relative rounded-md p-1 hover:bg-primary-50"
        >
          <Bell className="size-3.5 text-tertiary-foreground" />
          <span className="absolute -right-0.5 -top-0.5 grid size-3 place-items-center rounded-full bg-danger text-[8px] font-bold text-white">
            3
          </span>
        </button>
      </div>
    </div>
  );
}

// ─── Quick actions row ───────────────────────────────────────────────────────
function QuickActions() {
  const [tooltipFor, setTooltipFor] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function flash(label: string) {
    if (timerRef.current) clearTimeout(timerRef.current);
    setTooltipFor(label);
    timerRef.current = setTimeout(() => setTooltipFor(null), 1500);
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {ACTIONS.map((a) => {
        const tone =
          a.tone === "moss"
            ? "bg-primary-100 text-primary-700 hover:bg-primary-200"
            : a.tone === "oat"
              ? "bg-background-subtle text-foreground hover:bg-primary-50"
              : "bg-card border border-border-soft text-foreground hover:bg-primary-50";
        return (
          <div key={a.label} className="relative">
            <motion.button
              type="button"
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              onClick={() => flash(a.label)}
              className={
                "inline-flex items-center gap-1 rounded-full px-2.5 py-[3px] text-[11px] font-medium transition-shadow hover:shadow-[0_6px_14px_-8px_rgba(61,74,53,0.35)] " +
                tone
              }
            >
              <span className="text-current">{a.icon}</span>
              <span>{a.label}</span>
            </motion.button>
            <AnimatePresence>
              {tooltipFor === a.label && (
                <motion.div
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="pointer-events-none absolute -top-9 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-md bg-foreground px-2 py-1 text-[10px] font-medium text-[#f0ead8] shadow-[0_8px_18px_-10px_rgba(20,26,16,0.55)]"
                >
                  Coming soon — sign up to access
                  <span
                    aria-hidden
                    className="absolute left-1/2 top-full -translate-x-1/2 border-x-4 border-t-4 border-x-transparent border-t-foreground"
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}

// ─── Stat row ────────────────────────────────────────────────────────────────
function StatRow({ reduced }: { reduced: boolean }) {
  // "Active students" ticks up by 1 every 8 seconds.
  const [students, setStudents] = useState(1247);
  useEffect(() => {
    if (reduced) return;
    const id = setInterval(() => setStudents((s) => s + 1), 8000);
    return () => clearInterval(id);
  }, [reduced]);

  return (
    <div className="grid grid-cols-3 gap-2.5">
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
        value={<LiveCount value={students} reduced={reduced} />}
        pillClass="bg-primary-100 text-primary-700"
        pillText="today"
      />
      <StatCard
        icon={<ClipboardList className="size-3.5" />}
        label="Vouchers pending"
        value={<AnimatedCounter to={38} duration={1.2} />}
        pillClass="bg-warning-bg text-warning-fg"
        pillText="action"
      />
    </div>
  );
}

function LiveCount({ value, reduced }: { value: number; reduced: boolean }) {
  const formatted = fmtIN.format(value);
  if (reduced) return <span>{formatted}</span>;
  return (
    <AnimatePresence mode="popLayout">
      <motion.span
        key={value}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="inline-block tabular-nums"
      >
        {formatted}
      </motion.span>
    </AnimatePresence>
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
    <motion.button
      type="button"
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.98 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className="relative cursor-default rounded-lg border border-border-soft bg-card p-3 text-left transition-[border-color] hover:border-primary-400"
    >
      <div className="flex items-center gap-1.5 text-[9px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
        <span className="text-primary-600">{icon}</span>
        {label}
      </div>
      <div className="mt-1.5 text-[16px] font-semibold leading-tight tabular-nums text-foreground">
        {value}
      </div>
      <span className={"absolute right-2.5 top-2.5 rounded-full px-2 py-[2px] text-[9px] font-medium " + pillClass}>
        {pillText}
      </span>
    </motion.button>
  );
}

// ─── Fee chart ───────────────────────────────────────────────────────────────
function FeeChart({ reduced }: { reduced: boolean }) {
  // Heights in PIXELS, not %. Percentages on flex children with no explicit
  // parent height collapse to 0 — that was the visible bug. Pixel heights
  // referenced against CHART_HEIGHT keep the chart deterministic and SSR-safe.
  const [bars, setBars] = useState<number[]>(INITIAL_BARS_PX);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const tickRef = useRef(0); // deterministic-ish picker for the live bar nudge

  useEffect(() => {
    if (reduced) return;
    const id = setInterval(() => {
      setBars((b) => {
        // Bias toward last two bars (Sat/Sun), alternate between them.
        const idx = tickRef.current % 2 === 0 ? 5 : 6;
        tickRef.current += 1;
        const next = [...b];
        // Bump by ~5% of CHART_HEIGHT (~6px). Cap at 95% so we never blow the canvas.
        next[idx] = Math.min(Math.round(CHART_HEIGHT * 0.95), next[idx] + 6);
        return next;
      });
    }, 6000);
    return () => clearInterval(id);
  }, [reduced]);

  // Progress strip values — stable.
  const progressTarget = 150000;
  const progressCollected = 130500; // 87% of target
  const progressPct = Math.round((progressCollected / progressTarget) * 100);

  return (
    <div className="col-span-7 rounded-xl border border-border-soft bg-card p-3.5">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-xs font-semibold text-foreground">Fee collection</div>
          <div className="text-[10px] text-tertiary-foreground">Last 7 days</div>
        </div>
        <span className="rounded-full bg-primary-100 px-2 py-[2px] text-[10px] font-medium text-primary-700">
          +24% vs last
        </span>
      </div>

      {/* Chart canvas — fixed pixel height; bars use explicit pixel height too. */}
      <div className="relative mt-3" style={{ height: CHART_HEIGHT }}>
        {/* Grid lines */}
        <div aria-hidden className="absolute inset-0 flex flex-col justify-between">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="block h-px w-full bg-border-soft/60" />
          ))}
        </div>

        {/* Bars + hover tooltip */}
        <div className="relative flex h-full items-end gap-1.5">
          {bars.map((h, i) => (
            <div
              key={i}
              className="relative flex h-full flex-1 items-end"
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx((x) => (x === i ? null : x))}
            >
              <motion.div
                initial={reduced ? { height: h } : { height: 0 }}
                whileInView={{ height: h }}
                animate={{ height: h }}
                viewport={{ once: true, margin: "-50px" }}
                transition={{
                  duration: 0.6,
                  delay: reduced ? 0 : 0.3 + i * 0.07,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="w-full rounded-t-md bg-gradient-to-t from-primary-700 to-primary-500"
              />
              <AnimatePresence>
                {hoverIdx === i && (
                  <motion.div
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                    className="pointer-events-none absolute -top-9 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-md bg-foreground px-2 py-1 text-[10px] font-medium text-[#f0ead8] shadow-[0_8px_18px_-10px_rgba(20,26,16,0.55)]"
                  >
                    {DAY_FULL[i]} · {formatPKR(dayValueFromPx(h))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-2 flex gap-1.5">
        {DAY_LABELS.map((d, i) => (
          <span key={i} className="flex-1 text-center text-[10px] tabular-nums text-tertiary-foreground">
            {d}
          </span>
        ))}
      </div>

      {/* Inline progress strip — replaces the standalone progress ring. */}
      <div className="mt-3 border-t border-border-soft pt-2.5">
        <div className="flex items-center justify-between text-[10px]">
          <span className="font-medium text-foreground">
            <span className="text-primary-700">{progressPct}%</span> collected
          </span>
          <span className="text-tertiary-foreground">
            target {formatPKR(progressTarget)}
          </span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-primary-100">
          <motion.div
            initial={reduced ? { width: `${progressPct}%` } : { width: 0 }}
            whileInView={{ width: `${progressPct}%` }}
            viewport={{ once: true, margin: "-50px" }}
            transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
            className="h-full rounded-full bg-gradient-to-r from-primary-600 to-primary-400"
          />
        </div>
      </div>
    </div>
  );
}

// ─── Vouchers list ───────────────────────────────────────────────────────────
function VouchersList({ reduced }: { reduced: boolean }) {
  const [vouchers, setVouchers] = useState<Voucher[]>(INITIAL_VOUCHERS);
  const [phase, setPhase] = useState<"awaiting-paid" | "awaiting-swap">("awaiting-paid");
  const [paused, setPaused] = useState(false);
  const [flashing, setFlashing] = useState<string | null>(null);
  const queueRef = useRef(0);

  useEffect(() => {
    if (reduced || paused) return;
    let timer: ReturnType<typeof setTimeout>;
    if (phase === "awaiting-paid") {
      timer = setTimeout(() => {
        setVouchers((v) => {
          if (v.length === 0) return v;
          const [head, ...rest] = v;
          if (head.status === "Pending") return [{ ...head, status: "Paid" }, ...rest];
          return v;
        });
        setPhase("awaiting-swap");
      }, 4000);
    } else {
      timer = setTimeout(() => {
        const template = VOUCHER_QUEUE[queueRef.current % VOUCHER_QUEUE.length];
        queueRef.current += 1;
        const nextRow: Voucher = { ...template, id: `${template.initials}-${queueRef.current}` };
        setVouchers((v) => [nextRow, ...v.slice(0, -1)]);
        setPhase("awaiting-paid");
      }, 8000);
    }
    return () => clearTimeout(timer);
  }, [phase, paused, reduced]);

  function flashRef(id: string) {
    setFlashing(id);
    setTimeout(() => {
      setFlashing((cur) => (cur === id ? null : cur));
    }, 1200);
  }

  return (
    <div
      className="col-span-5 rounded-xl border border-border-soft bg-card p-3.5"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="mb-2 flex items-center justify-between">
        <div className="text-xs font-semibold text-foreground">Recent vouchers</div>
        <span className="text-[10px] text-tertiary-foreground">
          {paused ? "paused" : "today"}
        </span>
      </div>
      <ul className="relative space-y-1.5">
        <AnimatePresence initial={false}>
          {vouchers.map((v) => (
            <motion.li
              key={v.id}
              layout
              initial={reduced ? false : { opacity: 0, y: -16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: 16 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              whileTap={{ scale: 0.98 }}
              onClick={() => flashRef(v.id)}
              className="relative flex cursor-default items-center gap-2 rounded-lg border border-border-soft px-2 py-1.5 transition-colors hover:bg-primary-50/50"
            >
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary-600 text-[10px] font-semibold text-primary-foreground">
                {v.initials}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[11px] font-semibold text-foreground">{v.name}</div>
                <div className="truncate text-[9px] text-tertiary-foreground">{v.klass}</div>
              </div>
              <div className="text-right">
                <div className="text-[11px] font-bold tabular-nums text-foreground">
                  {formatPKR(v.amount)}
                </div>
              </div>
              <StatusPill status={v.status} />
              <AnimatePresence>
                {flashing === v.id && (
                  <motion.span
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-foreground px-2 py-0.5 text-[10px] font-medium text-[#f0ead8] shadow-[0_8px_18px_-10px_rgba(20,26,16,0.55)]"
                  >
                    Voucher #{v.ref}
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </div>
  );
}

function StatusPill({ status }: { status: VoucherStatus }) {
  return (
    <motion.span
      layout
      transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
      className={
        "absolute -top-1.5 right-2 inline-flex items-center gap-1 rounded-full px-2 py-[2px] text-[9px] font-medium " +
        STATUS_PILL[status]
      }
    >
      <AnimatePresence initial={false} mode="wait">
        {status === "Paid" && (
          <motion.span
            key="check"
            initial={{ scale: 0, rotate: -30, opacity: 0 }}
            animate={{ scale: 1, rotate: 0, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
            className="inline-flex"
          >
            <Check className="size-2.5" strokeWidth={3} />
          </motion.span>
        )}
      </AnimatePresence>
      <motion.span key={status} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.18 }}>
        {status}
      </motion.span>
    </motion.span>
  );
}

// ─── Floating notification (collapsible macOS-style) ─────────────────────────
function FloatingNotification({ reduced }: { reduced: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const [idx, setIdx] = useState(0);
  const wrapperRef = useRef<HTMLDivElement>(null);

  // Cycle messages while collapsed; pause when expanded so the user can read.
  useEffect(() => {
    if (reduced || expanded) return;
    const id = setInterval(() => setIdx((i) => (i + 1) % NOTIFICATIONS.length), 12000);
    return () => clearInterval(id);
  }, [reduced, expanded]);

  // Click outside closes the expanded panel.
  useEffect(() => {
    if (!expanded) return;
    function onPointer(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setExpanded(false);
      }
    }
    document.addEventListener("mousedown", onPointer);
    return () => document.removeEventListener("mousedown", onPointer);
  }, [expanded]);

  const current = NOTIFICATIONS[idx];

  return (
    <div
      ref={wrapperRef}
      className="absolute -right-4 -top-6 z-30 hidden sm:block"
    >
      <AnimatePresence mode="wait" initial={false}>
        {!expanded ? (
          <motion.button
            key="single"
            type="button"
            onClick={() => setExpanded(true)}
            initial={reduced ? { opacity: 1, rotate: 2 } : { opacity: 0, y: -12, rotate: 6 }}
            animate={{ opacity: 1, y: 0, rotate: 2 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
            className="flex items-center gap-2.5 rounded-xl border border-border-soft bg-card px-3.5 py-2.5 text-left shadow-[0_18px_40px_-22px_rgba(20,26,16,0.45)] hover:shadow-[0_22px_50px_-22px_rgba(20,26,16,0.55)]"
          >
            <NotifIcon kind={current.icon} />
            <div className="min-w-[160px]">
              <AnimatePresence mode="wait">
                <motion.div
                  key={idx}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                >
                  <div className="text-[12px] font-semibold leading-tight text-foreground">
                    {current.title}
                  </div>
                  <div className="text-[10px] leading-tight text-tertiary-foreground">
                    {current.time} · {current.sub}
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
            <span className="km-pulse ml-1 inline-block size-1.5 rounded-full bg-primary-600" />
          </motion.button>
        ) : (
          <motion.div
            key="stack"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="w-[260px] space-y-1.5"
          >
            {/* Header strip with close button. */}
            <div className="flex items-center justify-between rounded-md bg-foreground/5 px-2 py-1">
              <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Activity
              </span>
              <button
                type="button"
                aria-label="Close notifications"
                onClick={() => setExpanded(false)}
                className="grid size-5 place-items-center rounded-md text-tertiary-foreground hover:bg-card hover:text-foreground"
              >
                <X className="size-3" />
              </button>
            </div>
            {NOTIFICATIONS.map((n, i) => (
              <motion.div
                key={n.title}
                initial={reduced ? false : { opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.28,
                  delay: reduced ? 0 : i * 0.05,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="flex items-start gap-2.5 rounded-lg bg-card p-3 shadow-[0_10px_26px_-18px_rgba(20,26,16,0.35)]"
              >
                <NotifIcon kind={n.icon} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12px] font-semibold leading-tight text-foreground">
                    {n.title}
                  </div>
                  <div className="truncate text-[10px] leading-tight text-tertiary-foreground">
                    {n.sub}
                  </div>
                </div>
                <span className="text-[9px] uppercase tracking-[0.1em] text-tertiary-foreground">
                  {n.time}
                </span>
              </motion.div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function NotifIcon({ kind }: { kind: Notif["icon"] }) {
  if (kind === "star")
    return (
      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-accent/20">
        <Star className="size-3.5 fill-accent text-accent" />
      </span>
    );
  if (kind === "msg")
    return (
      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary-100">
        <MessageSquare className="size-3.5 text-primary-700" />
      </span>
    );
  return (
    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-success-bg">
      <Check className="size-3.5 text-success-fg" />
    </span>
  );
}
