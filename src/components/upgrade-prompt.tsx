// Reusable "this feature isn't on your plan" card. Looks up the human display
// name + description from the features catalogue and links to /upgrade-required
// with the feature code so the destination page can deep-link the upgrade
// conversation. Drop in anywhere we want a contextual upsell.
"use client";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const STALE_TIME_MS = 5 * 60 * 1000;

export function UpgradePrompt({
  feature,
  requiredPlan,
}: {
  feature: string;
  requiredPlan?: string;
}) {
  const { data: catalogue } = trpc.billing.listFeatures.useQuery(undefined, {
    staleTime: STALE_TIME_MS,
  });
  const meta = catalogue?.find((f) => f.code === feature);

  const planSuffix = requiredPlan ? `the ${requiredPlan} plan` : "a higher plan";
  const upgradeHref = `/upgrade-required?feature=${encodeURIComponent(feature)}${
    requiredPlan ? `&plan=${encodeURIComponent(requiredPlan)}` : ""
  }`;

  return (
    <Card className="bg-primary-50/40">
      <CardHeader>
        <div className="flex items-start gap-3">
          <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary-100 text-primary-700">
            <Sparkles className="size-4" />
          </div>
          <div className="flex-1">
            <CardTitle>Upgrade required</CardTitle>
            <CardDescription>
              {meta?.name ?? feature} is available on {planSuffix}.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      {meta?.description && (
        <CardContent className="text-sm text-muted-foreground">
          {meta.description}
        </CardContent>
      )}
      <CardFooter>
        <Link href={upgradeHref}>
          <Button variant="action" size="sm">
            Upgrade
          </Button>
        </Link>
      </CardFooter>
    </Card>
  );
}
