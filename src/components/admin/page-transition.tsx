// Wraps the admin <main> content in a motion.div keyed on pathname so every
// route navigation triggers the standard pageEnter (fade + slight rise).
"use client";
import { motion, AnimatePresence } from "framer-motion";
import { usePathname } from "next/navigation";
import { pageEnter } from "@/lib/motion";

export function AdminPageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={pathname}
        initial={pageEnter.initial}
        animate={pageEnter.animate}
        exit={{ opacity: 0, y: -4 }}
        transition={pageEnter.transition}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
