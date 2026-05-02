// Top-level client wizard. Calls onboarding.getCurrentState to figure out
// where to start (resume in progress, kick off step 0, or bounce out if
// completed). Renders the right step component based on local state, which
// is initialised from the server-side answer.
"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { trpc } from "@/lib/trpc";
import { WelcomeStep } from "./steps/welcome";
import { InstitutionStep } from "./steps/institution";
import { HeadOfficeStep } from "./steps/head-office";
import { BranchesStep } from "./steps/branches";
import { AcademicYearStep } from "./steps/academic-year";
import { TeamStep } from "./steps/team";
import { DoneStep } from "./steps/done";
import type { OnboardingStep } from "@/lib/onboarding-schemas";

const STEP_ORDER: OnboardingStep[] = [
  "welcome",
  "institution",
  "head_office",
  "more_branches",
  "academic_year",
  "team",
  "done",
];

// Map the server's "last completed step" to the wizard's step index. The
// server records what's *done*; the wizard shows what's *next*. The welcome
// row is the special baseline — when the institution row is freshly created
// the step is "welcome" and we still need to show step 0 first time.
function resumeIndex(step: OnboardingStep): number {
  if (step === "welcome") return 0;
  const i = STEP_ORDER.indexOf(step);
  if (i === -1) return 0;
  return Math.min(i + 1, STEP_ORDER.length - 1);
}

export function OnboardingWizard({ userName }: { userName: string }) {
  const router = useRouter();
  const utils = trpc.useUtils();
  const stateQuery = trpc.onboarding.getCurrentState.useQuery();
  const startOrResume = trpc.onboarding.startOrResume.useMutation();
  const completeBranches = trpc.onboarding.completeBranchesStep.useMutation();
  const skipTeam = trpc.onboarding.skipTeamStep.useMutation();
  const completeMut = trpc.onboarding.complete.useMutation();

  const [stepIndex, setStepIndex] = useState<number | null>(null);
  const [institutionId, setInstitutionId] = useState<string | null>(null);

  useEffect(() => {
    if (!stateQuery.data || stepIndex !== null) return;
    const s = stateQuery.data;
    if (s.kind === "completed") {
      router.replace("/dashboard");
      return;
    }
    if (s.kind === "not_started") {
      setStepIndex(0);
      return;
    }
    setInstitutionId(s.institutionId);
    setStepIndex(resumeIndex(s.currentStep));
  }, [stateQuery.data, stepIndex, router]);

  if (stateQuery.isLoading || stepIndex === null) {
    return (
      <main className="flex min-h-screen flex-1 items-center justify-center bg-background">
        <p className="text-sm text-muted-foreground">Loading…</p>
      </main>
    );
  }

  const advance = () => setStepIndex((i) => (i === null ? 1 : Math.min(i + 1, STEP_ORDER.length - 1)));
  const goBack = () => setStepIndex((i) => (i === null ? 0 : Math.max(i - 1, 0)));
  const refresh = () => utils.onboarding.getCurrentState.invalidate();

  const partial =
    stateQuery.data?.kind === "in_progress" ? stateQuery.data.partialData : null;

  switch (stepIndex) {
    case 0:
      return (
        <WelcomeStep
          userName={userName}
          onNext={async () => {
            const result = await startOrResume.mutateAsync();
            setInstitutionId(result.institutionId);
            await refresh();
            advance();
          }}
        />
      );
    case 1:
      return (
        <InstitutionStep
          initial={partial?.institution ?? undefined}
          onBack={goBack}
          onNext={async () => {
            await refresh();
            advance();
          }}
        />
      );
    case 2:
      return (
        <HeadOfficeStep
          initial={
            partial?.branches.find((b) => b.isHeadOffice)
              ? {
                  name: partial.branches.find((b) => b.isHeadOffice)!.name,
                  address: partial.branches.find((b) => b.isHeadOffice)!.address,
                  phone: partial.branches.find((b) => b.isHeadOffice)!.phone,
                }
              : undefined
          }
          onBack={goBack}
          onNext={async () => {
            await refresh();
            advance();
          }}
        />
      );
    case 3:
      return (
        <BranchesStep
          initial={
            partial?.branches
              .filter((b) => !b.isHeadOffice)
              .map((b) => ({
                id: b.id,
                name: b.name,
                address: b.address,
                phone: b.phone,
              })) ?? []
          }
          onBack={goBack}
          onNext={async () => {
            await completeBranches.mutateAsync();
            await refresh();
            advance();
          }}
        />
      );
    case 4:
      return (
        <AcademicYearStep
          initial={
            partial?.academicYear
              ? {
                  name: partial.academicYear.name,
                  startDate: partial.academicYear.startDate,
                  endDate: partial.academicYear.endDate,
                  examModel: partial.academicYear.examModel,
                  defaultGradingScaleId: partial.academicYear.defaultGradingScaleId,
                }
              : undefined
          }
          onBack={goBack}
          onNext={async () => {
            await refresh();
            advance();
          }}
        />
      );
    case 5:
      return (
        <TeamStep
          branches={(partial?.branches ?? []).map((b) => ({
            id: b.id,
            name: b.name,
            isHeadOffice: b.isHeadOffice,
          }))}
          onBack={goBack}
          onSkip={async () => {
            await skipTeam.mutateAsync();
            await refresh();
            advance();
          }}
          onInvited={async () => {
            await refresh();
            advance();
          }}
        />
      );
    case 6:
      return (
        <DoneStep
          institutionId={institutionId}
          partial={
            partial
              ? {
                  institution: partial.institution,
                  branches: partial.branches.map((b) => ({
                    id: b.id,
                    name: b.name,
                    isHeadOffice: b.isHeadOffice,
                  })),
                  academicYear: partial.academicYear
                    ? {
                        name: partial.academicYear.name,
                        examModel: partial.academicYear.examModel as string,
                      }
                    : null,
                }
              : null
          }
          onFinish={async () => {
            const result = await completeMut.mutateAsync();
            router.push("/dashboard");
            router.refresh();
            return result;
          }}
        />
      );
    default:
      return null;
  }
}
