// Right-side gradient spotlight on the owner dashboard. Reuses the existing
// `owner.institutionStats` tRPC query (same source as InstitutionOverview)
// so we don't add a new procedure — react-query shares the cached payload
// between this component and InstitutionOverview.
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

  return (
    <SpotlightPanel
      eyebrow="Institution overview"
      rangeOptions={RANGES}
      activeRange={range}
      onRangeChange={(next) => setRange(next as (typeof RANGES)[number])}
      primaryLabel="This month's collection"
      primaryValue={stats ? formatPKR(stats.thisMonthCollection) : "—"}
      primarySubtitle={
        stats
          ? `${formatPKR(stats.thisMonthPending)} pending · ${activeBranches} ${
              activeBranches === 1 ? "branch" : "branches"
            }`
          : "Loading…"
      }
      stats={[
        {
          label: "Students",
          value: stats ? stats.totalStudents.toLocaleString() : "—",
          hint: stats ? `${stats.totalActiveInquiries} inquiries open` : undefined,
        },
        {
          label: "Staff",
          value: stats ? stats.totalStaff.toLocaleString() : "—",
          hint: "active",
        },
        {
          label: "Defaulters",
          value: stats ? stats.totalDefaulters.toLocaleString() : "—",
          hint: "overdue fees",
        },
        {
          label: "Branches",
          value: stats ? stats.activeBranches.toLocaleString() : "—",
          hint: `of ${stats?.totalBranches ?? 0} total`,
        },
      ]}
    />
  );
}
