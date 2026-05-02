// Tenant landing page when the (app) layout determines the subscription is
// not usable for trial-end / general-expiry / past-due / no-subscription
// reasons. Shared copy across all four reasons; the caption disambiguates.
import { GateCard } from "../_components/gate-card";

const REASON_CAPTIONS: Record<string, string> = {
  "trial-expired": "Trial ended",
  expired: "Subscription expired",
  "past-due": "Payment overdue",
  "no-subscription": "No active subscription",
};

export default async function SubscriptionExpiredPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  const { reason } = await searchParams;
  const caption = (reason && REASON_CAPTIONS[reason]) ?? "Subscription ended";

  return (
    <GateCard
      caption={caption}
      heading="Your Knewtons trial has ended"
      body="We hope you've enjoyed exploring Knewtons. To keep your data and continue using the platform, please upgrade to a paid plan."
      actions={[
        {
          kind: "primary",
          href: "mailto:hello@knewtons.pk?subject=Upgrade%20my%20Knewtons%20plan",
          label: "Contact us to upgrade",
        },
        { kind: "ghost", href: "/api/auth/sign-out", label: "Sign out" },
      ]}
      footer="Your data is preserved for 60 days. After that, it may be deleted."
    />
  );
}
