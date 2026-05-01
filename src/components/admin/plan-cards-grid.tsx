// Staggered plan cards for /admin/plans. The plan with code === "pro" gets a
// gold "Most popular" accent and a slight scale-up.
"use client";
import Link from "next/link";
import { motion } from "framer-motion";
import { Check } from "lucide-react";
import { stagger, staggerItem } from "@/lib/motion";

type PlanCard = {
  id: string;
  code: string;
  name: string;
  description: string;
  isActive: boolean;
  isDefaultTrial: boolean;
  trialDays: number;
  displayOrder: number;
  featureNames: string[];
};

export function PlanCardsGrid({ plans }: { plans: PlanCard[] }) {
  return (
    <motion.div
      initial="initial"
      whileInView="animate"
      viewport={{ once: true, margin: "-50px" }}
      variants={stagger}
      className="grid gap-5 md:grid-cols-2 lg:grid-cols-4"
    >
      {plans.map((p) => {
        const isPopular = p.code === "pro";
        return (
          <motion.div
            key={p.id}
            variants={staggerItem}
            whileHover={{ y: -2 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className={
              "relative flex flex-col rounded-xl border bg-card p-6 shadow-[0_1px_0_rgba(20,26,16,0.03)] transition-shadow hover:shadow-[0_10px_28px_-14px_rgba(61,74,53,0.22)] " +
              (isPopular
                ? "border-accent ring-2 ring-accent/40 lg:scale-[1.03]"
                : "border-border-soft hover:border-primary-600")
            }
          >
            {isPopular && (
              <span className="absolute -top-3 left-6 rounded-full bg-accent px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-accent-foreground">
                Most popular
              </span>
            )}
            {p.isDefaultTrial && (
              <span className="absolute right-4 top-4 rounded-full bg-info-bg px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-info-fg">
                Default trial
              </span>
            )}
            <Link href={`/admin/plans/${p.id}`} className="block">
              <h3 className="text-lg font-bold text-foreground hover:text-primary-600">
                {p.name}
              </h3>
              <p className="mt-1 font-mono text-xs text-tertiary-foreground">{p.code}</p>
            </Link>
            <p className="mt-3 min-h-[3rem] text-sm text-muted-foreground">
              {p.description || "—"}
            </p>
            <div className="mt-4 flex items-center gap-3 text-xs text-tertiary-foreground">
              <span>
                Trial:{" "}
                <span className="font-medium text-foreground">{p.trialDays}d</span>
              </span>
              <span aria-hidden className="text-border-strong">
                ·
              </span>
              <span>
                {p.isActive ? (
                  <span className="text-primary-600">Active</span>
                ) : (
                  <span className="text-tertiary-foreground">Inactive</span>
                )}
              </span>
            </div>
            <ul className="mt-5 flex-1 space-y-2 border-t border-border-soft pt-4">
              {p.featureNames.length === 0 ? (
                <li className="text-xs text-tertiary-foreground">No features assigned.</li>
              ) : (
                p.featureNames.map((name) => (
                  <li
                    key={name}
                    className="flex items-start gap-2 text-sm text-muted-foreground"
                  >
                    <Check className="mt-0.5 size-4 shrink-0 text-primary-600" />
                    <span>{name}</span>
                  </li>
                ))
              )}
            </ul>
            <Link
              href={`/admin/plans/${p.id}`}
              className="mt-5 inline-flex justify-center rounded-md border border-primary-600 px-3 py-1.5 text-sm font-medium text-primary-600 transition-colors hover:bg-primary-600 hover:text-primary-foreground"
            >
              Edit features
            </Link>
          </motion.div>
        );
      })}
    </motion.div>
  );
}
