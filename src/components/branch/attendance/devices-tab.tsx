// Devices tab — biometric / RFID / QR scaffolding lands in stage 3.
"use client";
import { Cpu } from "lucide-react";

export function DevicesTab({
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
      <Cpu className="mx-auto size-8 text-tertiary-foreground" />
      <h2 className="mt-3 text-base font-semibold text-foreground">
        Devices coming up
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Biometric, RFID, and QR scanner integration arrives in the next
        stage.
      </p>
    </div>
  );
}
