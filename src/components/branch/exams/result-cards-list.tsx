// Result cards listing. Filters mirror the print page so the user can
// preview, then "Print all visible" reuses the same query params on the
// bulk-print route.
"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowLeft, Printer, ScrollText } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";

const RESULT_TINTS: Record<string, string> = {
  pass: "bg-success-bg text-success-fg ring-success/20",
  fail: "bg-danger-bg text-danger-fg ring-danger/20",
  compartment: "bg-warning-bg text-warning-fg ring-warning/20",
  absent: "bg-background-subtle text-muted-foreground ring-border-soft",
};

export function ResultCardsList({
  branchId,
  examId,
}: {
  branchId: string;
  examId: string;
}) {
  const exam = trpc.exam.getById.useQuery({ id: examId });
  const classes = React.useMemo(() => {
    if (!exam.data) return [];
    const map = new Map<string, string>();
    for (const r of exam.data.examSubjects) map.set(r.class.id, r.class.name);
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [exam.data]);

  const [classId, setClassId] = React.useState<string>("");
  const [sectionId, setSectionId] = React.useState<string>("");
  const [onlyFailed, setOnlyFailed] = React.useState(false);
  const [topN, setTopN] = React.useState<string>("");

  React.useEffect(() => {
    if (!classId && classes[0]) setClassId(classes[0].id);
  }, [classId, classes]);

  const candidates = trpc.marks.listResultCardCandidates.useQuery(
    {
      examId,
      classId: classId || undefined,
      sectionId: sectionId || undefined,
      onlyFailed,
      topN: topN ? Number(topN) : undefined,
    },
    { enabled: !!exam.data },
  );

  const sectionOptions = React.useMemo(() => {
    if (!candidates.data) return [];
    const map = new Map<string, string>();
    for (const c of candidates.data) {
      if (c.student.sectionId) map.set(c.student.sectionId, c.student.sectionId);
    }
    return Array.from(map.keys());
  }, [candidates.data]);

  function bulkPrintHref(): string {
    const qs = new URLSearchParams();
    if (classId) qs.set("classId", classId);
    if (sectionId) qs.set("sectionId", sectionId);
    if (onlyFailed) qs.set("onlyFailed", "1");
    if (topN) qs.set("topN", topN);
    return `/b/${branchId}/exams/${examId}/result-cards/bulk-print?${qs.toString()}`;
  }

  return (
    <div>
      <Link
        href={`/b/${branchId}/exams/${examId}?subtab=results`}
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Back to exam
      </Link>

      <header className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Result cards
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {exam.data?.exam.name}
          </p>
        </div>
        <Link
          href={bulkPrintHref()}
          target="_blank"
          rel="noopener"
          className="inline-flex items-center gap-1 rounded-lg bg-primary-700 px-3 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary-800"
        >
          <Printer className="size-4" /> Print all visible
        </Link>
      </header>

      <div className="mt-5 grid gap-3 rounded-xl border border-border-soft bg-card p-4 shadow-[0_1px_0_rgba(20,26,16,0.03)] sm:grid-cols-4">
        <div>
          <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Class
          </label>
          <select
            value={classId}
            onChange={(e) => setClassId(e.target.value)}
            className="mt-1 h-9 w-full rounded-lg border border-input bg-card px-3 text-sm"
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Section
          </label>
          <select
            value={sectionId}
            onChange={(e) => setSectionId(e.target.value)}
            className="mt-1 h-9 w-full rounded-lg border border-input bg-card px-3 text-sm"
          >
            <option value="">All</option>
            {sectionOptions.map((id) => (
              <option key={id} value={id}>
                {id}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-end">
          <label className="inline-flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={onlyFailed}
              onChange={(e) => setOnlyFailed(e.target.checked)}
              className="size-4 accent-primary-600"
            />
            Only failed / compartment
          </label>
        </div>
        <div>
          <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Only top N
          </label>
          <input
            type="number"
            min={1}
            value={topN}
            onChange={(e) => setTopN(e.target.value)}
            className="mt-1 h-9 w-full rounded-lg border border-input bg-card px-3 text-sm"
            placeholder="(all)"
          />
        </div>
      </div>

      {candidates.isLoading ? (
        <div className="mt-5">
          <Skeleton className="h-32" />
        </div>
      ) : !candidates.data || candidates.data.length === 0 ? (
        <div className="mt-5 rounded-xl border border-dashed border-border-soft bg-card p-10 text-center">
          <ScrollText className="mx-auto size-8 text-tertiary-foreground" />
          <p className="mt-3 text-sm text-muted-foreground">
            No result cards in this view.
          </p>
        </div>
      ) : (
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {candidates.data.map((row, i) => (
            <motion.div
              key={row.result.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: i * 0.02 }}
            >
              <Link
                href={`/b/${branchId}/exams/${examId}/result-cards/${row.student.id}/print`}
                target="_blank"
                rel="noopener"
                className="group flex flex-col rounded-xl border border-border-soft bg-card p-4 shadow-[0_1px_0_rgba(20,26,16,0.03)] transition hover:border-primary-300"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold text-foreground">
                      {row.student.firstName} {row.student.lastName}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      Roll {row.student.rollNumber ?? "—"} · GR {row.student.grNumber}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ring-1 ring-inset",
                      RESULT_TINTS[row.result.resultStatus],
                    )}
                  >
                    {row.result.resultStatus}
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 border-t border-border-soft pt-3 text-xs">
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.08em] text-tertiary-foreground">
                      Position
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-foreground tabular-nums">
                      {row.result.positionInClass ?? "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.08em] text-tertiary-foreground">
                      %
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-foreground tabular-nums">
                      {Number(row.result.percentage).toFixed(1)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.08em] text-tertiary-foreground">
                      Grade
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-semibold text-foreground">
                      {row.result.letterGrade ?? "—"}
                    </p>
                  </div>
                </div>
              </Link>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
