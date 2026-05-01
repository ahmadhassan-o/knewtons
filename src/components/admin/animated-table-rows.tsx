// Stagger-on-mount wrapper for table rows. Pass an array of cells per row;
// the body fades each row up in a 50ms stagger. Used by /admin/tenants and
// any list where row entry should feel orchestrated.
"use client";
import * as React from "react";
import { motion } from "framer-motion";
import { stagger, staggerItem } from "@/lib/motion";

export function AnimatedTableBody({ children }: { children: React.ReactNode }) {
  return (
    <motion.tbody
      initial="initial"
      animate="animate"
      variants={stagger}
      className="[&_tr:last-child]:border-0"
    >
      {children}
    </motion.tbody>
  );
}

export function AnimatedTableRow({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.tr
      variants={staggerItem}
      className={
        "border-b border-border-soft transition-colors hover:bg-primary-50/60 " + (className ?? "")
      }
    >
      {children}
    </motion.tr>
  );
}
