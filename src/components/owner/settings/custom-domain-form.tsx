// Custom-domain card. Plan-gated: when the institution's plan doesn't
// include `custom_domain`, FeatureGate renders <UpgradePrompt> instead.
// The owner enters a bare domain (no scheme); we leave actual DNS
// verification to V2 and surface a clear "pending" state in the meantime.
"use client";
import * as React from "react";
import { toast } from "sonner";
import { Loader2, ExternalLink } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/onboarding/field";
import { SettingsSection } from "./section";
import { FeatureGate } from "@/components/feature-gate";

const DOMAIN_RE = /^(?!-)[a-z0-9-]+(?<!-)(?:\.(?!-)[a-z0-9-]+(?<!-))+$/;

export function CustomDomainForm({
  initialDomain,
  initialVerifiedAt,
}: {
  initialDomain: string | null;
  initialVerifiedAt: Date | null;
}) {
  return (
    <FeatureGate
      feature="custom_domain"
      fallback={
        <SettingsSection
          title="Custom domain"
          description="Run Knewtons under your own domain (e.g. abc-school.edu.pk)."
        >
          <div className="rounded-lg border border-border-soft bg-background-subtle p-4 text-sm text-muted-foreground">
            <p className="font-medium text-foreground">Available on Pro and Enterprise plans.</p>
            <p className="mt-1">
              Your current plan doesn't include custom domains.{" "}
              <a
                className="font-medium text-primary-700 hover:underline"
                href="mailto:hello@knewtons.pk?subject=Upgrade%20for%20custom%20domain"
              >
                Contact us to upgrade.
              </a>
            </p>
          </div>
        </SettingsSection>
      }
    >
      <CustomDomainEditor
        initialDomain={initialDomain}
        initialVerifiedAt={initialVerifiedAt}
      />
    </FeatureGate>
  );
}

function CustomDomainEditor({
  initialDomain,
  initialVerifiedAt,
}: {
  initialDomain: string | null;
  initialVerifiedAt: Date | null;
}) {
  const utils = trpc.useUtils();
  const setDomain = trpc.institution.setCustomDomain.useMutation();
  const [value, setValue] = React.useState<string>(initialDomain ?? "");
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const trimmed = value.trim().toLowerCase();
  const dirty = (initialDomain ?? "") !== trimmed;
  const verified = !!initialVerifiedAt && initialDomain === trimmed;

  async function save() {
    setError(null);
    if (trimmed && !DOMAIN_RE.test(trimmed)) {
      setError("Plain domain only — no http:// or trailing slash.");
      return;
    }
    setSubmitting(true);
    try {
      await setDomain.mutateAsync({ customDomain: trimmed || null });
      await utils.institution.getMine.invalidate();
      toast.success(trimmed ? "Domain saved. Add the CNAME to verify." : "Custom domain cleared.");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Save failed";
      if (msg.toLowerCase().includes("claimed")) {
        setError(msg);
      } else {
        toast.error(msg);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SettingsSection
      title="Custom domain"
      description="Map your school's own domain (e.g. abc-school.edu.pk) to Knewtons."
      action={
        initialDomain ? (
          <span
            className={
              verified
                ? "rounded-full bg-success-bg px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-success-fg"
                : "rounded-full bg-warning-bg px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-warning-fg"
            }
          >
            {verified ? "Verified" : "Pending verification"}
          </span>
        ) : null
      }
      footer={
        <Button
          variant="action"
          disabled={!dirty || submitting}
          onClick={save}
        >
          {submitting && <Loader2 className="size-4 animate-spin" />}
          {submitting ? "Saving…" : "Save domain"}
        </Button>
      }
    >
      <Field label="Custom domain" hint="Lowercase, no scheme" error={error ?? undefined}>
        <Input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="abc-school.edu.pk"
          className="font-mono"
        />
      </Field>

      <div className="mt-5 rounded-lg border border-border-soft bg-background-subtle p-4">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          DNS instructions
        </p>
        <p className="mt-2 text-sm text-foreground">
          Add a CNAME record in your DNS provider:
        </p>
        <pre className="mt-2 overflow-x-auto rounded-md bg-foreground/[0.03] px-3 py-2 font-mono text-xs text-foreground">
          {`CNAME   ${trimmed || "your-domain"}   →   app.knewtons.pk`}
        </pre>
        <p className="mt-3 inline-flex items-center gap-1 text-xs text-muted-foreground">
          <ExternalLink className="size-3" />
          Domain verification will land in V2 — for now setting the field records intent.
        </p>
      </div>
    </SettingsSection>
  );
}
