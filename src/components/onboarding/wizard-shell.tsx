// Shared wizard chrome: brand wordmark, progress dots, "Step X of 7" caption,
// step heading + helper, slot for the step body, and a footer for Back +
// Continue (or whatever the step needs).
"use client";
import { motion, AnimatePresence } from "framer-motion";
import { Logo } from "@/components/brand/logo";
import { ProgressDots } from "./progress-dots";

export function WizardShell({
  step,
  totalSteps = 7,
  heading,
  subheading,
  children,
  footer,
}: {
  step: number;
  totalSteps?: number;
  heading: string;
  subheading?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <main className="flex min-h-screen flex-1 flex-col items-center justify-start bg-background px-4 py-8 sm:py-12">
      <div className="mb-6 sm:mb-8">
        <Logo size="lg" href="/" />
      </div>
      <div className="w-full max-w-[640px]">
        <ProgressDots current={step} />
        <div className="mx-auto mt-8 rounded-2xl border border-border-soft bg-card p-6 shadow-[0_8px_30px_-20px_rgba(20,26,16,0.18)] sm:p-8">
          <p className="text-[12px] font-medium uppercase tracking-[0.1em] text-primary-700">
            Step {step + 1} of {totalSteps}
          </p>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={step}
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            >
              <h1 className="mt-2 text-2xl font-bold tracking-tight text-foreground md:text-3xl">
                {heading}
              </h1>
              {subheading && (
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground md:text-base">
                  {subheading}
                </p>
              )}
              <div className="mt-6">{children}</div>
            </motion.div>
          </AnimatePresence>
          {footer && (
            <div className="mt-8 flex items-center justify-between gap-3 border-t border-border-soft pt-6">
              {footer}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
