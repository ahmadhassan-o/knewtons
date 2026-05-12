// PEMS-style greeting strip. "Hi <Name>! 👋" headline, a soft contextual
// subtitle, plus a meta line with the current date + the institution / branch
// label. Time-of-day decision is made at request time using Pakistan
// Standard Time so the wording matches the user's clock.
import { format } from "date-fns";

function timeOfDayForKarachi(now: Date): "morning" | "afternoon" | "evening" {
  // Asia/Karachi is UTC+5; using Intl.DateTimeFormat picks up the right hour
  // independent of where the Vercel region happens to render.
  const hour = Number(
    new Intl.DateTimeFormat("en-PK", {
      timeZone: "Asia/Karachi",
      hour: "numeric",
      hour12: false,
    }).format(now),
  );
  if (Number.isNaN(hour) || hour < 12) return "morning";
  if (hour < 17) return "afternoon";
  return "evening";
}

export function WelcomeStrip({
  firstName,
  institutionName,
  branchLabel,
  now = new Date(),
}: {
  firstName: string;
  institutionName: string;
  branchLabel: string;
  now?: Date;
}) {
  const tod = timeOfDayForKarachi(now);
  const dateLabel = format(now, "EEEE, MMMM d, yyyy");
  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight text-gray-900 md:text-[28px]">
        Hi {firstName}! <span aria-hidden>👋</span>
      </h1>
      <p className="mt-1 text-sm text-gray-500">
        Good {tod} — here's what's happening at{" "}
        <span className="font-medium text-gray-700">{institutionName}</span> today.
      </p>
      <p className="mt-1 text-xs text-gray-400">
        {dateLabel} · {branchLabel}
      </p>
    </section>
  );
}
