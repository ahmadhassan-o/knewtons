// Landing page when a user tries to access a feature their plan doesn't
// include. The triggering feature is passed as ?feature=<code>; we look up
// the human display name from the features table.
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { features } from "@/db/schema/billing";
import { GateCard } from "../_components/gate-card";

export default async function UpgradeRequiredPage({
  searchParams,
}: {
  searchParams: Promise<{ feature?: string; plan?: string }>;
}) {
  const { feature, plan } = await searchParams;

  let featureName: string | null = null;
  if (feature) {
    const [row] = await db
      .select({ name: features.name })
      .from(features)
      .where(eq(features.code, feature))
      .limit(1);
    featureName = row?.name ?? null;
  }

  const planLabel = plan ? `the ${plan} plan` : "a higher plan";
  const featureLabel = featureName ?? feature ?? "This feature";

  return (
    <GateCard
      caption="Upgrade required"
      heading="This feature requires a higher plan"
      body={
        <>
          <strong className="text-foreground">{featureLabel}</strong> is available on {planLabel}.
          Contact us to upgrade.
        </>
      }
      actions={[
        {
          kind: "primary",
          href: `mailto:hello@knewtons.pk?subject=Upgrade%20for%20${encodeURIComponent(feature ?? "feature")}`,
          label: "Contact us to upgrade",
        },
        { kind: "ghost", href: "/dashboard", label: "Back to dashboard" },
      ]}
    />
  );
}
