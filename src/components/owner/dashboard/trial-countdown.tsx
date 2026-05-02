// Slim trial countdown banner. Shown only when the institution's
// subscription is in trialing state with a future trialEndsAt.
import Link from "next/link";
import { Clock, ArrowRight } from "lucide-react";

export function TrialCountdown({
  daysLeft,
  totalDays = 14,
}: {
  daysLeft: number;
  totalDays?: number;
}) {
  const used = Math.max(0, totalDays - Math.max(0, daysLeft));
  const pct = Math.max(0, Math.min(100, (used / totalDays) * 100));
  return (
    <section className="rounded-xl border border-accent/40 bg-primary-50 px-4 py-3 shadow-[0_1px_0_rgba(20,26,16,0.03)]">
      <div className="flex items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent/20 text-primary-700">
          <Clock className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground">
            Trial: {daysLeft} {daysLeft === 1 ? "day" : "days"} left
          </p>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-card">
            <div
              className="h-full rounded-full bg-primary-600 transition-[width] duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
        <Link
          href="/settings/subscription"
          className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-sm font-medium text-primary-700 transition hover:bg-primary-100"
        >
          Upgrade now
          <ArrowRight className="size-3.5" />
        </Link>
      </div>
    </section>
  );
}
