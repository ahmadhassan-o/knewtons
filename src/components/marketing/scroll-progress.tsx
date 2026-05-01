// 1px moss bar fixed under the header that tracks page scroll. Wired through
// useScroll → useSpring so the bar feels physical, not janky.
"use client";
import { motion, useScroll, useSpring } from "framer-motion";

export function ScrollProgress({ topClass = "top-14" }: { topClass?: string }) {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 220, damping: 32, mass: 0.4 });
  return (
    <motion.div
      aria-hidden
      style={{ scaleX, transformOrigin: "0 0" }}
      className={`fixed inset-x-0 ${topClass} z-50 h-px bg-primary-600`}
    />
  );
}
