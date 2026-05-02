// Step 0 — welcome screen. Single button kicks off startOrResume; we don't
// surface that mutation here (the parent does it on the onNext callback) so
// the screen stays focused on the friendly greeting.
"use client";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { WizardShell } from "../wizard-shell";

export function WelcomeStep({
  userName,
  onNext,
}: {
  userName: string;
  onNext: () => Promise<void>;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <WizardShell
      step={0}
      heading={`Welcome to Knewtons, ${userName.split(" ")[0] ?? userName}.`}
      subheading="Let's set up your institution. This takes about 5 minutes. You can skip optional steps and finish them later."
      footer={
        <div className="ml-auto">
          <Button
            variant="action"
            size="lg"
            disabled={loading}
            onClick={async () => {
              setLoading(true);
              setError(null);
              try {
                await onNext();
              } catch (e) {
                setError(e instanceof Error ? e.message : "Something went wrong");
              } finally {
                setLoading(false);
              }
            }}
          >
            {loading ? "Starting…" : "Get started"}
            <ArrowRight className="size-4" />
          </Button>
        </div>
      }
    >
      <p className="text-sm text-muted-foreground">
        We'll ask a few quick questions about your school or college, branches,
        academic year, and exam model. Your data is private — only your team
        sees it.
      </p>
      {error && (
        <p className="mt-4 rounded-md bg-danger-bg px-3 py-2 text-sm text-danger-fg">
          {error}
        </p>
      )}
    </WizardShell>
  );
}
