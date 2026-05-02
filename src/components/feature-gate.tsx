// Render-prop component that conditionally renders children based on the
// tenant's plan. Pair with useFeature() for inline checks; reach for this
// when the gated UI is a discrete subtree.
//
//   <FeatureGate feature="custom_domain">
//     <CustomDomainSettings />
//   </FeatureGate>
"use client";
import { useFeature } from "@/hooks/use-feature";
import { Skeleton } from "@/components/ui/skeleton";
import { UpgradePrompt } from "./upgrade-prompt";

export function FeatureGate({
  feature,
  children,
  fallback,
}: {
  feature: string;
  children: React.ReactNode;
  fallback?: React.ReactNode;
}) {
  const { hasAccess, isLoading } = useFeature(feature);

  if (isLoading) {
    return <Skeleton className="h-32 w-full rounded-xl" />;
  }

  if (hasAccess) return <>{children}</>;

  return <>{fallback ?? <UpgradePrompt feature={feature} />}</>;
}
