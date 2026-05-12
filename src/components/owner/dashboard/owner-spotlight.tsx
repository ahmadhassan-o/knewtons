// Right-side gradient spotlight on the owner dashboard. Reuses the existing
// `owner.institutionStats` tRPC query (same source as InstitutionOverview)
// so we don't add a new procedure — react-query shares the cached payload
// between this component and InstitutionOverview.
//
// PEMS-style "Institution overview": hero "Net position" number (collected
// minus pending) + a cash-positive / watch indicator + a 2x2 stats grid of
// the four money lenses we have data for today (Collected, Pending,
// Defaulters, Branches).
"use client";
import * as React from "react";
import { trpc } from "@/lib/trpc";
import { formatPKR } from "@/lib/format";
import { SpotlightPanel } from "@/components/ui/spotlight-panel";

const RANGES = ["MTD", "QTD", "YTD"] as const;

export function OwnerSpotlight({
  activeBranches,
}: {
  activeBranches: number;
}) {
  const [range, setRange] = React.useState<(typeof RANGES)[number]>("MTD");
  const statsQuery = trpc.owner.institutionStats.useQuery();
  const stats = statsQuery.data;

  const collected = stats?.thisMonthCollection ?? 0;
  const pending = stats?.thisMonthPending ?? 0;
  const netPosition = collected - pending;
  const positive = netPosition >= 0;

  const indicator = stats
    ? positive
      ? { dot: "bg-emerald-300", text: "Cash positive this period" }
      : { dot: "bg-amber-300", text: "Watch — pending exceeds collected" }
    : null;

  return (
    <SpotlightPanel
      eyebrow="Institution overview"
      rangeOptions={RANGES}
      activeRange={range}
      onRangeChange={(next) => setRange(next as (typeof RANGES)[number])}
      primaryLabel="Net position"
      primaryValue={stats ? formatPKR(netPosition) : "—"}
      primarySubtitle={
        indicator ? (
          <span className="inline-flex items-center gap-1.5">
            <span className={`size-1.5 rounded-full ${indicator.dot}`} aria-hidden />
            {indicator.text}
          </span>
        ) : (
          "Loading…"
        )
      }
      stats={[
        {
          label: "Fees collected",
          value: stats ? formatPKR(collected) : "—",
          hint: "this month · MTD",
        },
        {
          label: "Pending fees",
          value: stats ? formatPKR(pending) : "—",
          hint: "money to collect",
        },
        {
          label: "Defaulters",
          value: stats ? stats.totalDefaulters.toLocaleString() : "—",
          hint: "overdue students",
        },
        {
          label: "Branches",
          value: stats ? stats.activeBranches.toLocaleString() : "—",
          hint: `${activeBranches} active`,
        },
      ]}
    />
  );
}
