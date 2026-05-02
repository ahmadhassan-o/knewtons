// Step 6 — completion summary. The "Go to dashboard" button calls
// onboarding.complete, which sets onboardingCompletedAt; the (app) layout
// then stops redirecting back here. Routes the user to /dashboard.
"use client";
import { useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Check, Building2, Calendar, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { WizardShell } from "../wizard-shell";

type Partial = {
  institution: {
    name?: string | null;
    institutionType?: string | null;
  };
  branches: { id: string; name: string; isHeadOffice: boolean }[];
  academicYear: { name: string; examModel: string } | null;
} | null;

const TYPE_LABELS: Record<string, string> = {
  school: "School",
  college: "College",
  school_and_college: "School + College",
};

const EXAM_MODEL_LABELS: Record<string, string> = {
  annual: "Annual",
  term_with_final: "Term + Final",
  term_weighted: "Term-weighted",
  semester: "Semester",
  continuous: "Continuous",
};

export function DoneStep({
  institutionId: _institutionId,
  partial,
  onFinish,
}: {
  institutionId: string | null;
  partial: Partial;
  onFinish: () => Promise<{ institutionId: string }>;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const branchCount = partial?.branches.length ?? 0;
  const headOffice = partial?.branches.find((b) => b.isHeadOffice);

  return (
    <WizardShell
      step={6}
      heading="Your institution is ready"
      subheading="One last click and you'll land in your owner dashboard."
      footer={
        <Button
          variant="action"
          size="lg"
          disabled={loading}
          onClick={async () => {
            setLoading(true);
            setError(null);
            try {
              await onFinish();
            } catch (e) {
              setLoading(false);
              setError(e instanceof Error ? e.message : "Could not complete onboarding");
            }
          }}
          className="ml-auto"
        >
          {loading ? "Finishing…" : "Go to my dashboard"}
          <ArrowRight className="size-4" />
        </Button>
      }
    >
      <motion.div
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="mx-auto mb-6 grid size-16 place-items-center rounded-full bg-primary-100 text-primary-700"
      >
        <Check className="size-8" />
      </motion.div>

      <div className="grid gap-3">
        <SummaryRow
          icon={Building2}
          label="Institution"
          value={
            partial?.institution.name && partial.institution.name !== "(setup in progress)"
              ? `${partial.institution.name}${
                  partial.institution.institutionType
                    ? ` · ${TYPE_LABELS[partial.institution.institutionType] ?? partial.institution.institutionType}`
                    : ""
                }`
              : "—"
          }
        />
        <SummaryRow
          icon={Building2}
          label={`Branches (${branchCount})`}
          value={
            branchCount === 0
              ? "—"
              : `${headOffice?.name ?? "Head Office"}${
                  branchCount > 1 ? ` and ${branchCount - 1} more` : ""
                }`
          }
        />
        <SummaryRow
          icon={Calendar}
          label="Academic year"
          value={
            partial?.academicYear
              ? `${partial.academicYear.name} · ${EXAM_MODEL_LABELS[partial.academicYear.examModel] ?? partial.academicYear.examModel}`
              : "—"
          }
        />
        <SummaryRow icon={Users} label="Trial" value="14 days · all core features" />
      </div>

      {error && (
        <p className="mt-4 rounded-md bg-danger-bg px-3 py-2 text-sm text-danger-fg">{error}</p>
      )}
    </WizardShell>
  );
}

function SummaryRow({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Check;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-border-soft bg-card p-3">
      <div className="grid size-9 shrink-0 place-items-center rounded-md bg-primary-100 text-primary-700">
        <Icon className="size-4" />
      </div>
      <div className="min-w-0">
        <p className="text-xs uppercase tracking-wider text-muted-foreground">{label}</p>
        <p className="mt-0.5 truncate text-sm font-medium text-foreground">{value}</p>
      </div>
    </div>
  );
}
