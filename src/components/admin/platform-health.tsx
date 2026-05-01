// Slim horizontal "platform health" strip on the admin dashboard. All
// indicators are placeholder (always green) until we wire real monitoring
// in. The km-pulse dot matches the marketing-site treatment.
import * as React from "react";

const INDICATORS = [
  { label: "Database", status: "Online" },
  { label: "Auth", status: "Online" },
  { label: "Email queue", status: "Operational" },
] as const;

export function PlatformHealth() {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border border-admin bg-card px-5 py-3 shadow-[0_1px_0_rgba(20,26,16,0.03)]">
      <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
        Platform health
      </span>
      {INDICATORS.map((i) => (
        <span key={i.label} className="flex items-center gap-2 text-sm">
          <span className="relative inline-flex">
            <span className="km-pulse absolute inline-block size-1.5 rounded-full bg-primary-700" />
            <span className="inline-block size-1.5 rounded-full bg-primary-700" />
          </span>
          <span className="font-medium text-foreground">{i.label}</span>
          <span className="text-tertiary-foreground">— {i.status}</span>
        </span>
      ))}
    </div>
  );
}
