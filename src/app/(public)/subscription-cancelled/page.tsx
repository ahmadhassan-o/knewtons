// Tenant landing page when the (app) layout determines the subscription was
// explicitly cancelled (status='cancelled'). Distinct copy from the
// expired/trial-end states because the user's intent was different.
import { GateCard } from "../_components/gate-card";

export default function SubscriptionCancelledPage() {
  return (
    <GateCard
      caption="Subscription cancelled"
      heading="Subscription cancelled"
      body="Your subscription was cancelled. To resume, contact support."
      actions={[
        {
          kind: "primary",
          href: "mailto:hello@knewtons.pk?subject=Resume%20my%20Knewtons%20subscription",
          label: "Contact us to upgrade",
        },
        { kind: "ghost", href: "/api/auth/sign-out", label: "Sign out" },
      ]}
      footer="Your data is preserved for 60 days. After that, it may be deleted."
    />
  );
}
