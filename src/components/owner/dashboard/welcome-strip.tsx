// Welcome strip for the dashboard. Server-renderable; the time-of-day
// greeting is decided at request time using Pakistan Standard Time
// (Asia/Karachi). Doesn't render a card — just one line of warm intro
// followed by a meta line with date + institution + branch context.
import { format } from "date-fns";

function greetingForKarachi(now: Date): string {
  // Asia/Karachi is UTC+5; we rebuild the local hour by adjusting the UTC
  // hour from the server-side Date. Using Intl.DateTimeFormat avoids
  // pulling in a tz library but is overkill here — a manual offset is
  // fine and deterministic across deploy environments.
  const hour = Number(
    new Intl.DateTimeFormat("en-PK", {
      timeZone: "Asia/Karachi",
      hour: "numeric",
      hour12: false,
    }).format(now),
  );
  if (Number.isNaN(hour)) return "Hello";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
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
  const greeting = greetingForKarachi(now);
  const dateLabel = format(now, "EEEE, MMMM d, yyyy");
  return (
    <section>
      <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
        {greeting}, {firstName}.
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {dateLabel} · <span className="font-medium text-foreground">{institutionName}</span>{" "}
        · {branchLabel}
      </p>
    </section>
  );
}
