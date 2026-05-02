// Step progress indicator: seven dots, current dot moss-700, completed dots
// moss-400, future dots oat-300. Smooth Framer transitions on state change.
"use client";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

const TOTAL_STEPS = 7;

export function ProgressDots({ current }: { current: number }) {
  return (
    <div
      className="flex items-center justify-center gap-2"
      aria-label={`Step ${current + 1} of ${TOTAL_STEPS}`}
    >
      {Array.from({ length: TOTAL_STEPS }).map((_, i) => {
        const state = i < current ? "done" : i === current ? "current" : "future";
        return (
          <motion.span
            key={i}
            layout
            initial={false}
            animate={{
              width: state === "current" ? 24 : 8,
              opacity: state === "future" ? 0.6 : 1,
            }}
            transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
            className={cn(
              "h-2 rounded-full",
              state === "done" && "bg-primary-400",
              state === "current" && "bg-primary-700",
              state === "future" && "bg-primary-100",
            )}
          />
        );
      })}
    </div>
  );
}
