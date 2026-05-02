// Client-side feature flag hook. Fetches the tenant's feature set once via
// `subscription.checkFeatures` and caches it for 5 minutes — features only
// change when an admin edits the plan, so a stale window is fine.
"use client";
import { trpc } from "@/lib/trpc";

const STALE_TIME_MS = 5 * 60 * 1000;

export function useFeature(featureCode: string): {
  hasAccess: boolean;
  isLoading: boolean;
} {
  const { data, isLoading } = trpc.subscription.checkFeatures.useQuery(
    undefined,
    { staleTime: STALE_TIME_MS },
  );

  return {
    hasAccess: data ? data.includes(featureCode) : false,
    isLoading,
  };
}
