// Placeholder onboarding page. The (app) layout sends users here when they
// have no active membership in any institution. Prompt 6 builds the wizard
// that creates an institution + trial subscription; for now just tell them
// to contact support.
import { GateCard } from "../_components/gate-card";

export default function OnboardingPage() {
  return (
    <GateCard
      caption="Welcome to Knewtons"
      heading="You haven't created an institution yet"
      body="The institution onboarding wizard isn't live yet. Contact support and we'll provision your tenant."
      actions={[
        {
          kind: "primary",
          href: "mailto:hello@knewtons.pk?subject=Provision%20my%20Knewtons%20institution",
          label: "Contact support",
        },
        { kind: "ghost", href: "/api/auth/sign-out", label: "Sign out" },
      ]}
    />
  );
}
