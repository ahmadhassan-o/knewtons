// Sticky marketing header. Compact 56px → shrinks to 48px on scroll. Adds a
// translucent oat backdrop + subtle shadow once the user scrolls past 24px.
// Scroll progress bar lives on the bottom edge.
"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { ScrollProgress } from "@/components/marketing/scroll-progress";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "#features", label: "Features" },
  { href: "#schools", label: "For Schools" },
  { href: "#colleges", label: "For Colleges" },
  { href: "#pricing", label: "Pricing" },
];

export function SiteHeader() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <>
      <header
        className={cn(
          "sticky top-0 z-40 border-b transition-all duration-200",
          scrolled
            ? "h-12 border-border bg-background/85 shadow-[0_4px_18px_-12px_rgba(20,26,16,0.18)] backdrop-blur"
            : "h-14 border-border-soft bg-background/70 backdrop-blur",
        )}
      >
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Logo size={scrolled ? "sm" : "md"} href="/" />
          <nav className="hidden items-center gap-7 md:flex">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="text-sm font-medium text-foreground transition-colors hover:text-primary-600"
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-2.5">
            <Link
              href="/sign-in"
              className="hidden rounded-md px-2.5 py-1.5 text-sm font-medium text-foreground transition-colors hover:text-primary-600 sm:inline"
            >
              Sign in
            </Link>
            <Link
              href="/sign-up"
              className="group/cta relative inline-flex items-center gap-1.5 rounded-lg bg-action px-3.5 py-2 text-sm font-medium text-action-foreground transition-all hover:-translate-y-px hover:bg-action-hover"
            >
              <span className="relative">
                Get started free
                <span
                  aria-hidden
                  className="absolute inset-x-0 -bottom-0.5 h-px scale-x-0 bg-accent transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/cta:scale-x-100 origin-left"
                />
              </span>
              <ArrowRight className="size-3.5 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/cta:translate-x-1" />
            </Link>
          </div>
        </div>
      </header>
      <ScrollProgress topClass={scrolled ? "top-12" : "top-14"} />
    </>
  );
}
