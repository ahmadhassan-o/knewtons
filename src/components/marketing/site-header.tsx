// Sticky marketing header. Cream background; turns solid + adds a small shadow
// once the user scrolls past 24px. Links use the moss hover treatment.
"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "#features", label: "Features" },
  { href: "#pricing", label: "Pricing" },
  { href: "#schools", label: "For Schools" },
  { href: "#colleges", label: "For Colleges" },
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
    <header
      className={cn(
        "sticky top-0 z-40 h-16 border-b transition-all duration-200",
        scrolled
          ? "border-border bg-background/95 shadow-[0_4px_18px_-12px_rgba(20,26,16,0.18)] backdrop-blur"
          : "border-border-soft bg-background/80 backdrop-blur",
      )}
    >
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Logo size="md" href="/" />
        <nav className="hidden items-center gap-7 md:flex">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="text-sm font-medium text-foreground hover:text-primary-600"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2.5">
          <Link
            href="/sign-in"
            className="hidden rounded-md px-2.5 py-1.5 text-sm font-medium text-foreground hover:text-primary-600 sm:inline"
          >
            Sign in
          </Link>
          <Link href="/sign-up">
            <Button variant="action">Get started free</Button>
          </Link>
        </div>
      </div>
    </header>
  );
}
