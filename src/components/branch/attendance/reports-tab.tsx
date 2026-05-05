// Reports tab — fleshed out in Phase C, stage 2. The placeholder card
// keeps the tab navigable without showing a broken empty state in the
// meantime.
"use client";
import { BarChart3 } from "lucide-react";

export function ReportsTab({ branchId }: { branchId: string }) {
  void branchId;
  return (
    <div className="rounded-xl border border-dashed border-border-soft bg-card p-10 text-center">
      <BarChart3 className="mx-auto size-8 text-tertiary-foreground" />
      <h2 className="mt-3 text-base font-semibold text-foreground">
        Reports coming up
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Per-student %, per-section average, daily trend, and at-risk lists
        ship in the next stage.
      </p>
    </div>
  );
}
