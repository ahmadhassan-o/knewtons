// Class-wise results table + a "Result cards" link out to the print
// surface. The full result-card render lives at
// /b/[branchId]/exams/[examId]/result-cards.
"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowRight, AlertTriangle, FileText, Printer } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";

type ExamSubjectRow = {
  examSubject: { id: string; classId: string };
  class: { id: string; name: string };
};

const RESULT_TINTS: Record<string, string> = {
  pass: "bg-success-bg text-success-fg ring-success/20",
  compartment: "bg-warning-bg text-warning-fg ring-warning/20",
  fail: "bg-danger-bg text-danger-fg ring-danger/20",
  absent: "bg-background-subtle text-muted-foreground ring-border-soft",
};

export function ExamResultsView({
  branchId,
  examId,
  examSubjects,
  isPublished,
}: {
  branchId: string;
  examId: string;
  examSubjects: ExamSubjectRow[];
  isPublished: boolean;
}) {
  const classes = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const r of examSubjects) map.set(r.class.id, r.class.name);
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [examSubjects]);
  const [classId, setClassId] = React.useState<string>("");
  React.useEffect(() => {
    if (!classId && classes[0]) setClassId(classes[0].id);
  }, [classId, classes]);

  // Class-results table only renders when results are published — that
  // is unchanged. Per Decision 3, the result-card entry-points stay
  // open for unpublished exams (teachers can still preview / print);
  // we just surface a visible warning so it's never a surprise.
  const list = trpc.marks.getClassResults.useQuery(
    { examId, classId },
    { enabled: !!classId && isPublished },
  );

  const firstClassId = classes[0]?.id;
  const bulkPrintHref =
    firstClassId
      ? `/b/${branchId}/exams/${examId}/result-cards/bulk-print?classId=${firstClassId}`
      : `/b/${branchId}/exams/${examId}/result-cards/bulk-print`;

  return (
    <div>
      {!isPublished && (
        <div className="mb-4 flex items-start gap-2 rounded-md border border-warning bg-warning-bg px-3 py-2 text-xs text-warning-fg">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <div>
            <b>Results not yet published.</b> You can still preview and print
            cards from here, but the per-class table below stays empty until
            you open marks entry and click <strong>Publish results</strong>.
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Class
          </label>
          <select
            value={classId}
            onChange={(e) => setClassId(e.target.value)}
            className="mt-1 h-9 rounded-lg border border-input bg-card px-3 text-sm"
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={bulkPrintHref}
            target="_blank"
            rel="noopener"
            className="inline-flex items-center gap-1 rounded-lg border border-border-strong bg-card px-3 py-2 text-sm font-medium text-foreground transition hover:bg-background-subtle"
          >
            <Printer className="size-4" /> Print result cards
          </Link>
          <Link
            href={`/b/${branchId}/exams/${examId}/result-cards`}
            className="inline-flex items-center gap-1 rounded-lg bg-primary-700 px-3 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary-800"
          >
            <FileText className="size-4" /> Result cards
            <ArrowRight className="size-4" />
          </Link>
        </div>
      </div>

      <section className="mt-4 overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
        {!isPublished ? (
          <p className="p-10 text-center text-sm text-muted-foreground">
            Per-class results appear here once the exam is published.
          </p>
        ) : list.isLoading ? (
          <div className="p-5">
            <Skeleton className="h-32" />
          </div>
        ) : !list.data || list.data.length === 0 ? (
          <p className="p-10 text-center text-sm text-muted-foreground">
            No results in this class yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border-soft bg-background-subtle text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                <tr>
                  <th className="px-5 py-3 text-left font-semibold">Rank</th>
                  <th className="px-3 py-3 text-left font-semibold">Roll</th>
                  <th className="px-3 py-3 text-left font-semibold">Name</th>
                  <th className="px-3 py-3 text-right font-semibold">
                    Total
                  </th>
                  <th className="px-3 py-3 text-right font-semibold">%</th>
                  <th className="px-3 py-3 text-left font-semibold">Grade</th>
                  <th className="px-3 py-3 text-left font-semibold">Status</th>
                  <th className="px-5 py-3 text-right font-semibold">Card</th>
                </tr>
              </thead>
              <tbody>
                {list.data.map((row) => (
                  <tr
                    key={row.result.id}
                    className="border-b border-border-soft last:border-b-0 transition hover:bg-primary-50/30"
                  >
                    <td className="px-5 py-2 align-middle tabular-nums text-foreground">
                      {row.result.positionInClass ?? "—"}
                    </td>
                    <td className="px-3 py-2 align-middle tabular-nums text-muted-foreground">
                      {row.student.rollNumber ?? "—"}
                    </td>
                    <td className="px-3 py-2 align-middle font-medium text-foreground">
                      {row.student.firstName} {row.student.lastName}
                    </td>
                    <td className="px-3 py-2 text-right align-middle tabular-nums">
                      {Number(row.result.totalMarksObtained).toFixed(0)} /{" "}
                      {Number(row.result.totalMaxMarks).toFixed(0)}
                    </td>
                    <td className="px-3 py-2 text-right align-middle tabular-nums font-semibold">
                      {Number(row.result.percentage).toFixed(2)}%
                    </td>
                    <td className="px-3 py-2 align-middle">
                      <span className="font-mono text-xs font-semibold text-foreground">
                        {row.result.letterGrade ?? "—"}
                      </span>
                    </td>
                    <td className="px-3 py-2 align-middle">
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ring-1 ring-inset",
                          RESULT_TINTS[row.result.resultStatus],
                        )}
                      >
                        {row.result.resultStatus}
                      </span>
                    </td>
                    <td className="px-5 py-2 text-right align-middle">
                      <Link
                        href={`/b/${branchId}/exams/${examId}/result-cards/${row.student.id}/print`}
                        className="text-xs font-medium text-primary-700 hover:underline"
                        target="_blank"
                        rel="noopener"
                      >
                        Open →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
