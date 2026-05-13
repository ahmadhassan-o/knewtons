"use client";
import * as React from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import type { Branch } from "@/db/schema/branches";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/onboarding/field";
import { SettingsSection } from "@/components/owner/settings/section";

export function BranchInfoCard({
  branch,
  canEdit,
}: {
  branch: Branch;
  canEdit: boolean;
}) {
  const utils = trpc.useUtils();
  const update = trpc.branch.updateSettings.useMutation();

  const [address, setAddress] = React.useState(branch.address ?? "");
  const [phone, setPhone] = React.useState(branch.phone ?? "");
  const [email, setEmail] = React.useState(branch.email ?? "");
  const [headName, setHeadName] = React.useState(branch.headName ?? "");
  const [emailError, setEmailError] = React.useState<string | null>(null);

  const typeLabel = branch.type === "college" ? "College" : "School";
  const typeClass =
    branch.type === "college"
      ? "bg-info-bg text-info-fg ring-info/20"
      : "bg-primary-100 text-primary-700 ring-primary-200";

  async function onSave() {
    setEmailError(null);
    if (email && !/.+@.+\..+/.test(email)) {
      setEmailError("Enter a valid email or leave blank.");
      return;
    }
    try {
      await update.mutateAsync({
        branchId: branch.id,
        address: address.trim() || null,
        phone: phone.trim() || null,
        email: email.trim() || "",
        headName: headName.trim() || null,
      });
      await utils.branch.get.invalidate({ id: branch.id });
      toast.success("Branch info saved.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save branch info");
    }
  }

  return (
    <SettingsSection
      title="Branch info"
      description="Public contact details. Shown on vouchers and result cards."
      action={
        <span
          className={`inline-flex h-6 items-center rounded-full px-2.5 text-[11px] font-semibold ring-1 ring-inset ${typeClass}`}
        >
          {typeLabel}
        </span>
      }
      footer={
        canEdit && (
          <Button
            variant="action"
            disabled={update.isPending}
            onClick={onSave}
          >
            {update.isPending && <Loader2 className="size-4 animate-spin" />}
            {update.isPending ? "Saving…" : "Save info"}
          </Button>
        )
      }
    >
      <div className="grid gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Branch name" hint="Managed by owner">
            <Input value={branch.name} disabled readOnly />
          </Field>
          <Field label="Principal / Head name" hint="Optional">
            <Input
              value={headName}
              onChange={(e) => setHeadName(e.target.value)}
              placeholder="e.g. Mrs. Ayesha Khan"
              maxLength={120}
              disabled={!canEdit}
            />
          </Field>
        </div>
        <Field label="Address">
          <textarea
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            rows={2}
            placeholder="House #, street, area, city"
            maxLength={500}
            disabled={!canEdit}
            className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:bg-background-subtle disabled:opacity-70"
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Phone">
            <Input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="042-1234567"
              inputMode="tel"
              maxLength={40}
              disabled={!canEdit}
            />
          </Field>
          <Field label="Email" error={emailError ?? undefined}>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="branch@school.edu.pk"
              maxLength={120}
              disabled={!canEdit}
            />
          </Field>
        </div>
      </div>
    </SettingsSection>
  );
}
