// Preview table for the bulk-import wizard. Renders the first N
// parsed rows with a validation pill and (when invalid) the inline
// error reason. Compact so the operator can eyeball a 100-row CSV at
// a glance.
"use client";
import * as React from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

type Row = {
  rowIndex: number;
  raw: Record<string, string>;
  result: { valid: boolean; errors: string[] };
};

export function ImportPreviewTable({
  rows,
  previewLimit = 10,
}: {
  rows: Row[];
  previewLimit?: number;
}) {
  const display = rows.slice(0, previewLimit);
  const hiddenCount = Math.max(0, rows.length - display.length);

  if (rows.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border-soft bg-card px-4 py-6 text-center text-sm text-muted-foreground">
        No rows parsed yet.
      </p>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="border-b border-border-soft bg-background-subtle text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
            <tr>
              <th className="px-3 py-2 text-left font-semibold">#</th>
              <th className="px-3 py-2 text-left font-semibold">Status</th>
              <th className="px-3 py-2 text-left font-semibold">Name</th>
              <th className="px-3 py-2 text-left font-semibold">Class</th>
              <th className="px-3 py-2 text-left font-semibold">Section</th>
              <th className="px-3 py-2 text-left font-semibold">Roll</th>
              <th className="px-3 py-2 text-left font-semibold">DOB</th>
              <th className="px-3 py-2 text-left font-semibold">Issue</th>
            </tr>
          </thead>
          <tbody>
            {display.map((row) => {
              const fullName = [row.raw.firstName, row.raw.lastName]
                .filter(Boolean)
                .join(" ");
              return (
                <tr
                  key={row.rowIndex}
                  className={cn(
                    "border-b border-border-soft last:border-b-0",
                    !row.result.valid && "bg-danger-bg/20",
                  )}
                >
                  <td className="px-3 py-1.5 tabular-nums text-muted-foreground">
                    {row.rowIndex}
                  </td>
                  <td className="px-3 py-1.5">
                    {row.result.valid ? (
                      <span className="inline-flex items-center gap-1 text-success-fg">
                        <CheckCircle2 className="size-3.5" /> Valid
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-danger-fg">
                        <AlertCircle className="size-3.5" /> Error
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-1.5 font-medium text-foreground">
                    {fullName || "—"}
                  </td>
                  <td className="px-3 py-1.5">{row.raw.className || "—"}</td>
                  <td className="px-3 py-1.5">{row.raw.sectionName || "—"}</td>
                  <td className="px-3 py-1.5 tabular-nums">
                    {row.raw.rollNumber || "—"}
                  </td>
                  <td className="px-3 py-1.5">{row.raw.dateOfBirth || "—"}</td>
                  <td className="px-3 py-1.5 text-danger-fg">
                    {row.result.errors[0] ?? ""}
                    {row.result.errors.length > 1 && (
                      <span className="ml-1 text-[10px] text-muted-foreground">
                        (+{row.result.errors.length - 1} more)
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {hiddenCount > 0 && (
        <p className="border-t border-border-soft bg-background-subtle/40 px-4 py-2 text-[11px] text-muted-foreground">
          Showing first {display.length} of {rows.length} rows.{" "}
          {hiddenCount.toLocaleString()} more will be processed on import.
        </p>
      )}
    </div>
  );
}
