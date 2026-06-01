// Contextual setup blocker rendered AT the action entry point when the
// upstream prerequisite is missing. Replaces the old dashboard-level
// "Complete your setup" checklist — instead of nagging on the dashboard,
// each downstream surface (exams, tests, attendance, voucher generation,
// payroll) shows a SetupGate when the data it needs hasn't been set up
// yet, with a CTA that drops the operator straight into the right
// setup screen.
//
// Layered ON TOP of access gates (gateBranchAccess + permissions) — by
// the time a SetupGate renders the user has already cleared the
// permission check; we're only telling them what additional setup is
// needed to use this surface.
import * as React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export type SetupGateCta = {
  label: string;
  href: string;
};

export function SetupGate({
  title,
  description,
  icon,
  primaryCta,
  secondaryCta,
  className,
}: {
  title: string;
  description: string;
  /** A lucide icon node. Rendered ~28px in a tinted circle. */
  icon: React.ReactNode;
  primaryCta: SetupGateCta;
  secondaryCta?: SetupGateCta;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-dashed border-primary-200 bg-primary-50/40 px-6 py-12 text-center sm:px-8 sm:py-16",
        className,
      )}
    >
      <div className="mx-auto grid size-14 place-items-center rounded-full bg-primary-100 text-primary-700">
        {icon}
      </div>
      <h2 className="mt-4 text-lg font-semibold tracking-tight text-foreground sm:text-xl">
        {title}
      </h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
        {description}
      </p>
      <div className="mt-6 flex flex-col items-center justify-center gap-2 sm:flex-row">
        <Button variant="action" asChild>
          <Link href={primaryCta.href}>
            {primaryCta.label}
            <ArrowRight className="size-4" />
          </Link>
        </Button>
        {secondaryCta && (
          <Button variant="outline" asChild>
            <Link href={secondaryCta.href}>{secondaryCta.label}</Link>
          </Button>
        )}
      </div>
    </div>
  );
}
