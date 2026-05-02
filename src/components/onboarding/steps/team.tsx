// Step 5 — first team invite (optional). On success we surface the temp
// password inline so the owner can pass it on; real email delivery lands
// later. Skip is just as valid as inviting.
"use client";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, ArrowLeft, Check } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { WizardShell } from "../wizard-shell";
import { Field } from "../field";
import {
  inviteFirstTeamMemberSchema,
  TEAM_INVITE_ROLES,
  type InviteFirstTeamMemberInput,
  type TeamInviteRole,
} from "@/lib/onboarding-schemas";

const ROLE_LABELS: Record<TeamInviteRole, string> = {
  branch_admin: "Branch Admin",
  accountant: "Accountant",
  receptionist: "Receptionist",
  academic_coordinator: "Academic Coordinator",
};

type BranchOption = { id: string; name: string; isHeadOffice: boolean };

export function TeamStep({
  branches,
  onBack,
  onSkip,
  onInvited,
}: {
  branches: BranchOption[];
  onBack: () => void;
  onSkip: () => Promise<void>;
  onInvited: () => Promise<void>;
}) {
  const mut = trpc.onboarding.inviteFirstTeamMember.useMutation();
  const [success, setSuccess] = useState<{ email: string; tempPassword: string } | null>(null);

  const headOfficeBranch = branches.find((b) => b.isHeadOffice);

  const {
    register,
    handleSubmit,
    setValue,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<InviteFirstTeamMemberInput>({
    resolver: zodResolver(inviteFirstTeamMemberSchema),
    defaultValues: {
      email: "",
      name: "",
      role: "branch_admin",
      branchId: headOfficeBranch?.id,
    },
  });

  const role = watch("role");
  const branchId = watch("branchId");

  if (success) {
    return (
      <WizardShell
        step={5}
        heading="Invite created"
        subheading={`We created an account for ${success.email}. Send them this temporary password — they'll change it on first sign-in.`}
        footer={
          <Button variant="action" size="lg" onClick={() => onInvited()} className="ml-auto">
            Continue <ArrowRight className="size-4" />
          </Button>
        }
      >
        <div className="rounded-lg border border-border-soft bg-primary-50/40 p-4">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">
            Temporary password
          </p>
          <p className="mt-1 select-all font-mono text-base font-semibold text-foreground">
            {success.tempPassword}
          </p>
          <p className="mt-3 flex items-start gap-2 text-xs text-muted-foreground">
            <Check className="mt-0.5 size-3.5 shrink-0 text-primary-600" />
            They can sign in at <code className="font-mono">/sign-in</code> with their email
            and this password.
          </p>
        </div>
      </WizardShell>
    );
  }

  return (
    <WizardShell
      step={5}
      heading="Invite your first team member"
      subheading="Optional — you can invite the rest of your team from settings later."
      footer={
        <>
          <Button variant="ghost" onClick={onBack}>
            <ArrowLeft className="size-4" /> Back
          </Button>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => onSkip()}>
              Skip for now
            </Button>
            <Button
              variant="action"
              size="lg"
              disabled={isSubmitting}
              onClick={handleSubmit(async (values) => {
                try {
                  const result = await mut.mutateAsync(values);
                  setSuccess({ email: result.email, tempPassword: result.tempPassword });
                } catch (e) {
                  setError("root", {
                    type: "server",
                    message: e instanceof Error ? e.message : "Invite failed",
                  });
                }
              })}
            >
              {isSubmitting ? "Sending…" : "Send invite & continue"}
            </Button>
          </div>
        </>
      }
    >
      <div className="grid gap-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Full name" error={errors.name?.message}>
            <Input {...register("name")} placeholder="Sara Khan" />
          </Field>
          <Field label="Email" error={errors.email?.message}>
            <Input type="email" {...register("email")} placeholder="sara@example.com" />
          </Field>
        </div>

        <Field label="Role" error={errors.role?.message}>
          <select
            value={role}
            onChange={(e) => setValue("role", e.target.value as TeamInviteRole)}
            className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
          >
            {TEAM_INVITE_ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Branch" error={errors.branchId?.message}>
          <select
            value={branchId ?? ""}
            onChange={(e) => setValue("branchId", e.target.value || undefined)}
            className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
          >
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
                {b.isHeadOffice ? " (Head Office)" : ""}
              </option>
            ))}
          </select>
        </Field>

        {errors.root?.message && (
          <p className="rounded-md bg-danger-bg px-3 py-2 text-sm text-danger-fg">
            {errors.root.message}
          </p>
        )}
      </div>
    </WizardShell>
  );
}
