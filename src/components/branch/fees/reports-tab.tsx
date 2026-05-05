// Reports tab — collection summary, outstanding, defaulter aging,
// payments-by-method. The full charts + CSV export land in commit 3.
"use client";
import * as React from "react";
import { BarChart3 } from "lucide-react";

export function ReportsTab({
  branchId: _branchId,
  canViewReports,
}: {
  branchId: string;
  canViewReports: boolean;
}) {
  if (!canViewReports) {
    return (
      <div className="rounded-2xl border border-dashed border-border-soft bg-card px-6 py-14 text-center">
        <div className="mx-auto grid size-12 place-items-center rounded-full bg-primary-100 text-primary-700">
          <BarChart3 className="size-5" />
        </div>
        <h3 className="mt-3 text-base font-semibold text-foreground">
          Restricted access
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Reports are visible to roles with the view_reports permission.
        </p>
      </div>
    );
  }
  return (
    <div className="rounded-2xl border border-dashed border-border-soft bg-card px-6 py-14 text-center">
      <div className="mx-auto grid size-12 place-items-center rounded-full bg-primary-100 text-primary-700">
        <BarChart3 className="size-5" />
      </div>
      <h3 className="mt-3 text-base font-semibold text-foreground">
        Reports
      </h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Collection, outstanding, aging, and payment-method reports land
        with the next commit.
      </p>
    </div>
  );
}
