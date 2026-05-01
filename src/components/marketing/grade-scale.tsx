// Animated grade-scale visual for the exam-engine section. A horizontal pill
// row showing IBCC-style grades; a moss indicator dot loops through them so
// the visual feels alive without screaming for attention.
"use client";
import { motion, useReducedMotion } from "framer-motion";

const GRADES = ["A1", "A", "B", "C", "D", "E"];
const SCHEMES = ["IBCC 10-pt", "HEC 4.0 GPA", "Term-with-Final", "Continuous"];

export function GradeScale({ className }: { className?: string }) {
  const reduced = useReducedMotion();
  return (
    <div className={className}>
      <div className="rounded-2xl border border-border-soft bg-card p-6 shadow-[0_18px_40px_-22px_rgba(20,26,16,0.35)]">
        <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-primary-600">
          Pick your scheme
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {SCHEMES.map((s, i) => (
            <motion.span
              key={s}
              initial={reduced ? { opacity: 1 } : { opacity: 0, y: 6 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ duration: 0.32, delay: 0.05 * i, ease: [0.16, 1, 0.3, 1] }}
              className={
                "rounded-full px-3 py-1 text-xs font-medium ring-1 " +
                (i === 0
                  ? "bg-primary-600 text-primary-foreground ring-primary-600"
                  : "bg-card text-muted-foreground ring-border-soft")
              }
            >
              {s}
            </motion.span>
          ))}
        </div>

        <div className="mt-7">
          <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-primary-600">
            Grade scale
          </div>
          <div className="mt-3 grid grid-cols-6 gap-1.5 text-center">
            {GRADES.map((g) => (
              <span
                key={g}
                className="rounded-lg border border-border-soft bg-background-subtle py-2 text-sm font-semibold text-foreground"
              >
                {g}
              </span>
            ))}
          </div>
          {/* Sliding indicator dot underneath the row. */}
          <div className="relative mt-2 h-1.5">
            <motion.span
              aria-hidden
              className="absolute top-0 size-1.5 rounded-full bg-accent"
              animate={
                reduced
                  ? { left: "8%" }
                  : {
                      left: ["8%", "25%", "42%", "58%", "75%", "92%", "8%"],
                    }
              }
              transition={{
                duration: reduced ? 0 : 6,
                repeat: reduced ? 0 : Infinity,
                ease: "easeInOut",
              }}
            />
          </div>
        </div>

        <div className="mt-7 grid grid-cols-3 gap-3 text-xs">
          <div className="rounded-lg border border-border-soft bg-background-subtle p-3">
            <div className="text-tertiary-foreground">Marks</div>
            <div className="mt-1 font-semibold text-foreground">82 / 100</div>
          </div>
          <div className="rounded-lg border border-border-soft bg-background-subtle p-3">
            <div className="text-tertiary-foreground">Grade</div>
            <div className="mt-1 font-semibold text-primary-700">A1</div>
          </div>
          <div className="rounded-lg border border-border-soft bg-background-subtle p-3">
            <div className="text-tertiary-foreground">GPA</div>
            <div className="mt-1 font-semibold text-foreground">3.8</div>
          </div>
        </div>
      </div>
    </div>
  );
}
