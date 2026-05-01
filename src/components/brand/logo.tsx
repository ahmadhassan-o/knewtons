// Knewtons wordmark. Moss "K" + charcoal "newtons" + a small antique-gold dot
// after the wordmark. The dot scales 1.4× on hover via CSS — kept off
// Framer here because the logo can render server-side anywhere.
//   - mono     — single colour (foreground), use on cream
//   - inverse  — oat colour, use on dark sections (footer, CTA bands)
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
  inverse = false,
  className,
  href,
}: {
  size?: Size;
  mono?: boolean;
  inverse?: boolean;
  className?: string;
  href?: string;
}) {
  const s = SIZE[size];

  const kColour = inverse
    ? "text-[#f0ead8]"
    : mono
      ? "text-foreground"
      : "text-primary-600";
  const tailColour = inverse ? "text-[#f0ead8]" : "text-foreground";
  const dotColour = inverse ? "bg-[#f0ead8]/80" : "bg-accent";

  const inner = (
    <span className={cn("group/logo inline-flex items-baseline font-bold tracking-tight", s.text, className)}>
      <span className={kColour}>K</span>
      <span className={cn("font-bold", tailColour)}>newtons</span>
      <span
        aria-hidden
        className={cn(
          "self-end rounded-full transition-transform duration-[220ms] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/logo:scale-[1.4]",
          dotColour,
          s.dot,
          s.gap,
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
