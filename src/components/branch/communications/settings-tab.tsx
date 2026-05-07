// Automated triggers settings — fleshed out in Phase E stage 3.
"use client";
import { Settings as SettingsIcon } from "lucide-react";

export function SettingsTab({
  branchId,
  canManage,
}: {
  branchId: string;
  canManage: boolean;
}) {
  void branchId;
  void canManage;
  return (
    <div className="rounded-xl border border-dashed border-border-soft bg-card p-10 text-center">
      <SettingsIcon className="mx-auto size-8 text-tertiary-foreground" />
      <h2 className="mt-3 text-base font-semibold text-foreground">
        Automated triggers coming up
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Welcome / absence / result-published / fee-reminder toggles ship
        in the next stage.
      </p>
    </div>
  );
}
