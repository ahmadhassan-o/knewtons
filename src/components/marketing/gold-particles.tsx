// Drifting gold dots layered behind the closing CTA. Each dot has a randomised
// duration + delay so they don't march in lockstep. Pure decorative — set to
// `aria-hidden` and skipped under prefers-reduced-motion.
"use client";
import { motion, useReducedMotion } from "framer-motion";
import { useMemo } from "react";

type Dot = {
  left: string;
  top: string;
  size: number;
  duration: number;
  delay: number;
  yShift: number;
  xShift: number;
};

function generate(count: number): Dot[] {
  const seed = [
    [12, 22],
    [22, 70],
    [38, 32],
    [50, 80],
    [62, 24],
    [74, 60],
    [86, 38],
  ];
  return Array.from({ length: count }, (_, i) => {
    const [l, t] = seed[i % seed.length];
    return {
      left: `${l + (i % 3)}%`,
      top: `${t + (i % 4)}%`,
      size: 4 + (i % 3) * 2,
      duration: 7 + (i % 5),
      delay: (i * 0.7) % 4,
      yShift: i % 2 === 0 ? -20 : 16,
      xShift: i % 3 === 0 ? 12 : -10,
    };
  });
}

export function GoldParticles({ count = 7 }: { count?: number }) {
  const reduced = useReducedMotion();
  const dots = useMemo(() => generate(count), [count]);
  if (reduced) return null;

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {dots.map((d, i) => (
        <motion.span
          key={i}
          className="absolute block rounded-full bg-accent"
          style={{
            left: d.left,
            top: d.top,
            width: d.size,
            height: d.size,
            opacity: 0.15,
          }}
          animate={{ y: [0, d.yShift, 0], x: [0, d.xShift, 0] }}
          transition={{
            duration: d.duration,
            repeat: Infinity,
            ease: "easeInOut",
            delay: d.delay,
          }}
        />
      ))}
    </div>
  );
}
