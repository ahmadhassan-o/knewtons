// 3 voucher mockups stacked + slightly fanned. The top voucher (Bank Copy)
// reads cleanly; the two behind it are angled so a viewer "feels" them.
// Whole stack lifts on hover.
"use client";
import { motion, useReducedMotion } from "framer-motion";

const COPIES = [
  { label: "Bank Copy", offsetX: 0, rotate: 0, z: 30 },
  { label: "School Copy", offsetX: 28, rotate: 5, z: 20 },
  { label: "Parent Copy", offsetX: 56, rotate: 10, z: 10 },
];

export function VoucherStack({ className }: { className?: string }) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      whileHover={reduced ? undefined : { y: -4 }}
      transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
      className={className}
      style={{ perspective: "1500px" }}
    >
      <div className="relative mx-auto h-[360px] w-full max-w-[420px]">
        {COPIES.map((c, i) => (
          <motion.article
            key={c.label}
            initial={reduced ? { opacity: 1 } : { opacity: 0, x: 0, rotate: 0 }}
            whileInView={{
              opacity: 1,
              x: c.offsetX,
              rotate: c.rotate,
            }}
            viewport={{ once: true, margin: "-50px" }}
            transition={{ duration: 0.6, delay: 0.1 * (COPIES.length - i), ease: [0.16, 1, 0.3, 1] }}
            style={{ zIndex: c.z }}
            className="absolute inset-0 origin-bottom-left rounded-xl border border-border-soft bg-card p-5 shadow-[0_18px_40px_-22px_rgba(20,26,16,0.35)]"
          >
            <div className="flex items-start justify-between">
              <div>
                <div className="text-[10px] font-medium uppercase tracking-[0.14em] text-primary-600">
                  Knewtons fee voucher
                </div>
                <div className="mt-1 text-base font-semibold text-foreground">
                  Beaconhouse · Lahore
                </div>
              </div>
              <span className="rounded-full bg-primary-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-primary-700">
                {c.label}
              </span>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-y-2 text-xs">
              <span className="text-tertiary-foreground">Student</span>
              <span className="text-right font-medium text-foreground">Ali Raza</span>
              <span className="text-tertiary-foreground">Class</span>
              <span className="text-right text-foreground">Grade 7 · Section A</span>
              <span className="text-tertiary-foreground">Roll No.</span>
              <span className="text-right font-mono text-foreground">B-072</span>
              <span className="text-tertiary-foreground">Month</span>
              <span className="text-right text-foreground">May 2026</span>
            </div>
            <div className="mt-4 rounded-lg border border-dashed border-border-strong p-3">
              <div className="flex justify-between text-xs">
                <span className="text-tertiary-foreground">Tuition</span>
                <span className="font-medium text-foreground">Rs 12,000</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-tertiary-foreground">Transport</span>
                <span className="font-medium text-foreground">Rs 1,800</span>
              </div>
              <div className="mt-2 flex justify-between border-t border-border-soft pt-2 text-sm font-bold">
                <span>Total payable</span>
                <span className="text-primary-700">Rs 13,800</span>
              </div>
            </div>
            <div className="mt-3 flex items-end justify-between text-[10px] text-tertiary-foreground">
              <span>Due: 10 May 2026</span>
              <span className="font-mono">KuickPay #4872-1290-7</span>
            </div>
          </motion.article>
        ))}
      </div>
    </motion.div>
  );
}
