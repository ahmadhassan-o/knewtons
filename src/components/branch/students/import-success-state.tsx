// Final state after a successful bulk import. Big confirmation tick,
// the imported count, plus a deep link to the student list so the
// operator can verify the rows landed.
"use client";
import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";

export function ImportSuccessState({
  imported,
  branchId,
  onImportAnother,
}: {
  imported: number;
  branchId: string;
  onImportAnother: () => void;
}) {
  return (
    <div className="rounded-xl border border-success/30 bg-success-bg/30 p-8 text-center">
      <CheckCircle2 className="mx-auto size-12 text-success-fg" />
      <h2 className="mt-3 text-xl font-bold text-foreground">
        {imported.toLocaleString()} student{imported === 1 ? "" : "s"} imported
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        All rows landed in this branch. You can view them now or upload another
        file.
      </p>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
        <Link
          href={`/b/${branchId}/students`}
          className="inline-flex items-center gap-1 rounded-lg bg-primary-700 px-4 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary-800"
        >
          View students
          <ArrowRight className="size-4" />
        </Link>
        <button
          type="button"
          onClick={onImportAnother}
          className="rounded-lg border border-border-soft bg-card px-4 py-2 text-sm font-medium text-foreground transition hover:border-primary-300"
        >
          Import another file
        </button>
      </div>
    </div>
  );
}
