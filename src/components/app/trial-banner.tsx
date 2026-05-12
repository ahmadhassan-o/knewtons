// Slim full-width strip that sits at the very top of the authenticated
// shell when the tenant is on a trialing subscription. Renders nothing
// when daysLeft is null. Replaces the per-page TrialCountdown card.
import Link from "next/link";
import { Gift, ArrowRight } from "lucide-react";

export function TrialBanner({
  daysLeft,
  upgradeHref = "/settings/subscription",
}: {
  daysLeft: number | null;
  upgradeHref?: string;
}) {
  if (daysLeft === null || daysLeft <= 0) return null;
  return (
    <div className="border-b border-primary-200 bg-primary-50 px-4 py-2 text-sm">
      <div className="flex items-center justify-between gap-3">
        <p className="flex min-w-0 items-center gap-2 text-primary-800">
          <Gift className="size-4 shrink-0 text-primary-600" aria-hidden />
          <span className="truncate">
            <span className="font-semibold">Trial:</span> {daysLeft}{" "}
            {daysLeft === 1 ? "day" : "days"} left
          </span>
        </p>
        <Link
          href={upgradeHref}
          className="inline-flex shrink-0 items-center gap-1 rounded-md bg-primary-600 px-2.5 py-1 text-xs font-semibold text-white shadow-sm transition hover:bg-primary-700"
        >
          Upgrade now
          <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      </div>
    </div>
  );
}
