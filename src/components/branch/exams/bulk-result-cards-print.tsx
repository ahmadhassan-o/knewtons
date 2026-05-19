// Bulk print. One listResultCardCandidates query for the IDs, then one
// getResultCardsBatch query to load all the cards at once. The CSS
// `.result-card + .result-card { page-break-before: always }` rule (in
// printStyles) ensures each card prints on its own sheet.
"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowLeft, Printer, Download } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { ResultCard, type ResultCardData } from "./result-card";
import { printStyles } from "./single-result-card-print";

export function BulkResultCardsPrint({
  branchId,
  examId,
  classId,
  sectionId,
  onlyFailed,
  topN,
}: {
  branchId: string;
  examId: string;
  classId: string;
  sectionId: string;
  onlyFailed: boolean;
  topN: number | undefined;
}) {
  const candidates = trpc.marks.listResultCardCandidates.useQuery({
    examId,
    classId: classId || undefined,
    sectionId: sectionId || undefined,
    onlyFailed,
    topN,
  });

  const studentIds = (candidates.data ?? []).map((r) => r.student.id);

  const batch = trpc.marks.getResultCardsBatch.useQuery(
    { examId, studentIds },
    { enabled: studentIds.length > 0 },
  );

  const isLoading = candidates.isLoading || batch.isLoading;
  const cards = (batch.data ?? []) as ResultCardData[];

  function onPrint() {
    if (typeof window !== "undefined") window.print();
  }
  function onDownloadPdf() {
    // Same as the single page — no extra PDF lib; operator uses "Save
    // as PDF" in the browser print dialog. A 40-student class prints
    // as a 40-page PDF with one card per sheet via the
    // .result-card + .result-card { page-break-before: always } rule.
    toast.info("Use 'Save as PDF' in the print dialog.");
    if (typeof window !== "undefined") window.print();
  }

  return (
    <div>
      <style>{printStyles}</style>
      <header className="print-hide flex items-center justify-between gap-3 border-b border-border-soft pb-3">
        <Link
          href={`/b/${branchId}/exams/${examId}/result-cards`}
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> Back
        </Link>
        <p className="text-sm text-muted-foreground">
          {cards.length} cards
        </p>
        <div className="flex items-center gap-2">
          <button
            onClick={onDownloadPdf}
            disabled={isLoading || cards.length === 0}
            className="inline-flex items-center gap-1 rounded-lg border border-border-strong bg-background-subtle px-3 py-2 text-sm font-medium text-foreground transition hover:bg-background disabled:opacity-50"
          >
            <Download className="size-4" /> Download PDF
          </button>
          <button
            onClick={onPrint}
            className="inline-flex items-center gap-1 rounded-lg bg-primary-700 px-3 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary-800"
            disabled={isLoading}
          >
            <Printer className="size-4" /> Print all
          </button>
        </div>
      </header>
      {isLoading ? (
        <p className="mt-5 text-sm text-muted-foreground">
          Loading {studentIds.length} cards…
        </p>
      ) : cards.length === 0 ? (
        <p className="mt-5 text-sm text-muted-foreground">
          No cards in this filter.
        </p>
      ) : (
        <div className="mt-5 grid gap-6 print:gap-0">
          {cards.map((card, i) => (
            <ResultCard key={i} data={card} />
          ))}
        </div>
      )}
    </div>
  );
}
