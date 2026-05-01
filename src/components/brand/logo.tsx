// Knewtons wordmark. Bold indigo "K" + slate "newtons" + a small amber accent
// dot after the wordmark. Set `mono` to render the entire wordmark in a single
// colour (slate-900 by default; pass `onDark` to flip to white for dark
// backgrounds).
import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

type Size = "sm" | "md" | "lg";

const SIZE: Record<Size, { text: string; dot: string; gap: string }> = {
  sm: { text: "text-base", dot: "h-1.5 w-1.5", gap: "ml-1.5" },
  md: { text: "text-xl", dot: "h-2 w-2", gap: "ml-2" },
  lg: { text: "text-3xl", dot: "h-2.5 w-2.5", gap: "ml-2.5" },
};

export function Logo({
  size = "md",
  mono = false,
  onDark = false,
  className,
  href,
}: {
  size?: Size;
  mono?: boolean;
  onDark?: boolean;
  className?: string;
  href?: string;
}) {
  const s = SIZE[size];
  const baseColour = onDark ? "text-white" : "text-slate-900";
  const kColour = mono ? baseColour : "text-primary-600";
  const tailColour = mono ? baseColour : onDark ? "text-white" : "text-slate-900";

  const inner = (
    <span className={cn("inline-flex items-baseline font-bold tracking-tight", s.text, className)}>
      <span className={kColour}>K</span>
      <span className={cn("font-bold", tailColour)}>newtons</span>
      <span
        aria-hidden
        className={cn(
          "self-end rounded-full bg-accent",
          s.dot,
          s.gap,
          mono && "opacity-70",
        )}
      />
    </span>
  );

  if (href) {
    return (
      <Link href={href} className="inline-flex items-center">
        {inner}
      </Link>
    );
  }
  return inner;
}
