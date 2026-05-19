// Wrapper around <ResultCard /> with a chrome strip (Back / Print) that
// hides under @media print. Shares its <style> with the bulk-print
// page via printStyles below.
"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowLeft, Printer, Download } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { ResultCard, type ResultCardData } from "./result-card";

export function SingleResultCardPrint({
  branchId,
  examId,
  studentId,
}: {
  branchId: string;
  examId: string;
  studentId: string;
}) {
  const card = trpc.marks.getResultCard.useQuery({ examId, studentId });
  function onPrint() {
    if (typeof window !== "undefined") window.print();
  }
  function onDownloadPdf() {
    // Same approach as voucher / payslip print — no extra PDF lib in
    // the project, so we trigger the browser print dialog and the
    // operator picks "Save as PDF".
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
        <div className="flex items-center gap-2">
          <button
            onClick={onDownloadPdf}
            className="inline-flex items-center gap-1 rounded-lg border border-border-strong bg-background-subtle px-3 py-2 text-sm font-medium text-foreground transition hover:bg-background"
          >
            <Download className="size-4" /> Download PDF
          </button>
          <button
            onClick={onPrint}
            className="inline-flex items-center gap-1 rounded-lg bg-primary-700 px-3 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary-800"
          >
            <Printer className="size-4" /> Print
          </button>
        </div>
      </header>
      {card.isLoading ? (
        <p className="mt-5 text-sm text-muted-foreground">Loading…</p>
      ) : !card.data ? (
        <p className="mt-5 text-sm text-muted-foreground">
          Could not load card.
        </p>
      ) : (
        <div className="mt-5">
          <ResultCard data={card.data as ResultCardData} />
        </div>
      )}
    </div>
  );
}

export const printStyles = `
@page {
  size: A4 portrait;
  margin: 10mm;
}
@media print {
  .print-hide { display: none !important; }
  body { background: white !important; }
  .result-card { box-shadow: none !important; }
  .result-card + .result-card { page-break-before: always; }
}
`;
