// Word-by-word fade-up. Splits the input on whitespace, wraps each word in a
// motion.span, and staggers them. Respects prefers-reduced-motion via Framer's
// useReducedMotion hook — falls back to a static render with no animation.
"use client";
import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

export function AnimatedText({
  text,
  as = "h1",
  className,
  wordClassName,
  staggerMs = 60,
  delayMs = 0,
}: {
  text: string;
  as?: "h1" | "h2" | "h3" | "p" | "span";
  className?: string;
  wordClassName?: string;
  staggerMs?: number;
  delayMs?: number;
}) {
  const reduced = useReducedMotion();
  const Tag = motion[as];
  const words = text.split(/(\s+)/);

  if (reduced) {
    const StaticTag = as as React.ElementType;
    return <StaticTag className={className}>{text}</StaticTag>;
  }

  return (
    <Tag
      initial="initial"
      animate="animate"
      variants={{
        animate: {
          transition: { staggerChildren: staggerMs / 1000, delayChildren: delayMs / 1000 },
        },
      }}
      className={cn("inline-block", className)}
    >
      {words.map((w, i) =>
        /^\s+$/.test(w) ? (
          <span key={i}> </span>
        ) : (
          <motion.span
            key={i}
            variants={{
              initial: { opacity: 0, y: "0.4em" },
              animate: { opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.16, 1, 0.3, 1] } },
            }}
            className={cn("inline-block will-change-[transform,opacity]", wordClassName)}
          >
            {w}
          </motion.span>
        ),
      )}
    </Tag>
  );
}
