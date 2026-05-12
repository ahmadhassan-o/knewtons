// Owner dashboard hero stat — "Total fees collected this month" with a
// 30-day collection sparkline + a one-line comparison vs. last month. Reuses
// the `owner.institutionStats` + `owner.collectionTrend` queries so it shares
// react-query cache with InstitutionOverview / OwnerSpotlight.
"use client";
import { Wallet } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { formatPKR } from "@/lib/format";
import { Skeleton } from "@/components/ui/skeleton";
import { PrimaryStatCard } from "@/components/ui/primary-stat-card";

export function OwnerPrimaryStat() {
  const statsQuery = trpc.owner.institutionStats.useQuery();
  const trendQuery = trpc.owner.collectionTrend.useQuery({ days: 30 });

  if (statsQuery.isLoading || !statsQuery.data) {
    return <Skeleton className="h-36 rounded-2xl" />;
  }

  const stats = statsQuery.data;
  const trend = trendQuery.data ?? [];
  const series = trend.map((p) => p.amount);

  // Half/half split: the second half of the period vs. the first half. Gives
  // a useful "vs. earlier this month" comparison without a separate query.
  let comparison = `${formatPKR(stats.thisMonthPending)} still pending`;
  if (series.length >= 14) {
    const mid = Math.floor(series.length / 2);
    const recent = series.slice(mid).reduce((s, v) => s + v, 0);
    const earlier = series.slice(0, mid).reduce((s, v) => s + v, 0);
    if (earlier > 0) {
      const deltaPct = Math.round(((recent - earlier) / earlier) * 100);
      const direction = deltaPct >= 0 ? "up" : "down";
      comparison =
        `${formatPKR(recent)} in the last ${series.length - mid} days · ` +
        `${direction} ${Math.abs(deltaPct)}% vs. the prior ${mid} days`;
    }
  }

  return (
    <PrimaryStatCard
      eyebrow="Total fees collected · this month"
      icon={<Wallet className="size-3.5" />}
      value={formatPKR(stats.thisMonthCollection)}
      comparison={comparison}
      series={series.length >= 2 ? series : undefined}
    />
  );
}
