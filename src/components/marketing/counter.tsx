// Animated count-up that fires when the element scrolls into view. Uses
// useMotionValue + animate so the rendered text updates without re-rendering
// the parent. Suffix is appended verbatim ("+", " students", etc.).
"use client";
import { useEffect, useRef, useState } from "react";
import { animate, useInView, useMotionValue } from "framer-motion";

export function Counter({
  to,
  duration = 1.4,
  suffix = "",
  className,
}: {
  to: number;
  duration?: number;
  suffix?: string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-30px" });
  const value = useMotionValue(0);
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (!inView) return;
    const controls = animate(value, to, {
      duration,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => setDisplay(Math.round(v)),
    });
    return () => controls.stop();
  }, [inView, to, duration, value]);

  return (
    <span ref={ref} className={className}>
      {display.toLocaleString()}
      {suffix}
    </span>
  );
}
