// Bulk-import wizard owner. Client component because the parse +
// preview pipeline runs in the browser before any server round-trip.
//
// Stages, in order:
//   1) Idle — show capacity + dropzone + template download.
//   2) Parsed — show preview table + summary banner + Import button.
//   3) Submitting — disable everything, show progress.
//   4) Done — render <ImportSuccessState />.
//   5) Server errors — render an inline error table + download report.
"use client";
import * as React from "react";
import { toast } from "sonner";
import { Download, FileWarning, Loader2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import {
  buildSampleCsv,
  parseImportFile,
  type ImportFileResult,
} from "@/lib/student-csv-parser";
import { ImportCapacityIndicator } from "./import-capacity-indicator";
import { ImportDropzone } from "./import-dropzone";
import { ImportPreviewTable } from "./import-preview-table";
import { ImportSuccessState } from "./import-success-state";

type ServerError = { rowIndex: number; message: string };

export function ImportWizard({ branchId }: { branchId: string }) {
  const utils = trpc.useUtils();
  const capacityQuery = trpc.branch.studentLimitInfo.useQuery({ branchId });
  const classesQuery = trpc.class.listForBranch.useQuery({ branchId });
  const bulkImport = trpc.student.bulkImport.useMutation();

  const [fileResult, setFileResult] = React.useState<ImportFileResult | null>(
    null,
  );
  const [fileName, setFileName] = React.useState<string | null>(null);
  const [imported, setImported] = React.useState<number | null>(null);
  const [serverErrors, setServerErrors] = React.useState<ServerError[]>([]);
  const [parsing, setParsing] = React.useState(false);

  const capacity = capacityQuery.data ?? null;
  const validRowCount = fileResult?.totals.valid ?? 0;
  const invalidRowCount = fileResult?.totals.invalid ?? 0;
  const wouldExceed = !!(
    capacity &&
    capacity.limit !== null &&
    capacity.currentCount + validRowCount > capacity.limit
  );

  function reset() {
    setFileResult(null);
    setFileName(null);
    setServerErrors([]);
    setImported(null);
  }

  async function handleFile(file: File) {
    setServerErrors([]);
    setImported(null);
    setFileName(file.name);
    setParsing(true);
    try {
      const classes = (classesQuery.data ?? []).map((c) => ({
        id: c.id,
        name: c.name,
        branchId,
        sections: c.sections.map((s) => ({ id: s.id, name: s.name })),
      }));
      const result = await parseImportFile(file, classes);
      setFileResult(result);
      if (result.totals.parsed === 0) {
        toast.error("CSV had no data rows.");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not parse CSV.");
      setFileResult(null);
    } finally {
      setParsing(false);
    }
  }

  async function onImport() {
    if (!fileResult) return;
    const validRows = fileResult.validated.filter((v) => v.result.valid);
    if (validRows.length === 0) {
      toast.error("No valid rows to import.");
      return;
    }
    const payload = validRows.map((v) => v.result.normalized!).map((n) => ({
      firstName: n.firstName,
      lastName: n.lastName,
      className: n.className,
      sectionName: n.sectionName,
      rollNumber: n.rollNumber,
      dateOfBirth: n.dateOfBirth,
      gender: n.gender,
      guardianName: n.guardianName,
      guardianPhone: n.guardianPhone,
      admissionDate: n.admissionDate,
      address: n.address,
      cnic: n.cnic,
    }));
    try {
      const res = await bulkImport.mutateAsync({
        branchId,
        students: payload,
      });
      if (res.errors.length > 0) {
        setServerErrors(res.errors);
        toast.error(
          `Import refused: ${res.errors.length} server validation error${res.errors.length === 1 ? "" : "s"}.`,
        );
        return;
      }
      setImported(res.imported);
      toast.success(`Imported ${res.imported} students.`);
      await utils.branch.studentLimitInfo.invalidate({ branchId });
      await utils.student.list.invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Import failed.");
    }
  }

  function downloadTemplate() {
    const csv = buildSampleCsv();
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "students-template.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function downloadErrorReport() {
    if (serverErrors.length === 0) return;
    const csv =
      "row_number,error_message\n" +
      serverErrors
        .map(
          (e) =>
            `${e.rowIndex},"${e.message.replace(/"/g, '""')}"`,
        )
        .join("\n") +
      "\n";
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "import-errors.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  if (imported !== null) {
    return (
      <div className="grid gap-5">
        {capacity && <ImportCapacityIndicator info={capacity} />}
        <ImportSuccessState
          imported={imported}
          branchId={branchId}
          onImportAnother={reset}
        />
      </div>
    );
  }

  return (
    <div className="grid gap-5">
      {capacityQuery.isLoading ? (
        <div className="h-24 animate-pulse rounded-xl bg-background-subtle" />
      ) : capacity ? (
        <ImportCapacityIndicator info={capacity} attempting={validRowCount} />
      ) : null}

      <section className="rounded-xl border border-border-soft bg-card p-4 shadow-[0_1px_0_rgba(20,26,16,0.03)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-foreground">
              Upload CSV
            </h2>
            <p className="text-sm text-muted-foreground">
              Required columns: first_name, last_name, class_name. Everything
              else is optional.
            </p>
          </div>
          <button
            type="button"
            onClick={downloadTemplate}
            className="inline-flex items-center gap-1 rounded-lg border border-border-soft bg-card px-3 py-1.5 text-xs font-medium text-foreground transition hover:border-primary-300"
          >
            <Download className="size-3" />
            Download template
          </button>
        </div>
        <div className="mt-4">
          <ImportDropzone onFile={handleFile} disabled={parsing} />
        </div>
        {fileName && (
          <p className="mt-3 text-xs text-muted-foreground">
            Selected: <span className="font-medium text-foreground">{fileName}</span>
            {parsing && (
              <span className="ml-2 inline-flex items-center gap-1">
                <Loader2 className="size-3 animate-spin" /> Parsing…
              </span>
            )}
          </p>
        )}
      </section>

      {fileResult && (
        <section className="grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-soft bg-background-subtle/40 px-4 py-3">
            <p className="text-sm">
              <span className="font-semibold tabular-nums text-foreground">
                {fileResult.totals.parsed}
              </span>{" "}
              rows parsed ·{" "}
              <span className="font-semibold tabular-nums text-success-fg">
                {validRowCount}
              </span>{" "}
              valid
              {invalidRowCount > 0 && (
                <>
                  {" · "}
                  <span className="font-semibold tabular-nums text-danger-fg">
                    {invalidRowCount}
                  </span>{" "}
                  errors
                </>
              )}
            </p>
            <button
              type="button"
              onClick={onImport}
              disabled={
                bulkImport.isPending ||
                validRowCount === 0 ||
                invalidRowCount > 0 ||
                wouldExceed
              }
              className="inline-flex items-center gap-1 rounded-lg bg-primary-700 px-4 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {bulkImport.isPending && (
                <Loader2 className="size-4 animate-spin" />
              )}
              Import {validRowCount} valid row{validRowCount === 1 ? "" : "s"}
            </button>
          </div>

          {wouldExceed && capacity && capacity.limit !== null && (
            <p className="rounded-lg border border-danger/30 bg-danger-bg/30 px-3 py-2 text-xs text-danger-fg">
              Importing {validRowCount} students would exceed your{" "}
              {capacity.planName} plan limit of {capacity.limit}. Upgrade your
              plan or archive existing students to make room.
            </p>
          )}

          {invalidRowCount > 0 && (
            <p className="rounded-lg border border-warning/30 bg-warning-bg/30 px-3 py-2 text-xs text-warning-fg">
              Fix the {invalidRowCount} error row{invalidRowCount === 1 ? "" : "s"} below
              in your CSV and upload again. The import button is disabled while
              any row has errors.
            </p>
          )}

          <ImportPreviewTable rows={fileResult.validated} />
        </section>
      )}

      {serverErrors.length > 0 && (
        <section className="rounded-xl border border-danger/40 bg-danger-bg/30 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="inline-flex items-center gap-2 text-sm font-semibold text-danger-fg">
              <FileWarning className="size-4" />
              Server refused {serverErrors.length} row
              {serverErrors.length === 1 ? "" : "s"}
            </p>
            <button
              type="button"
              onClick={downloadErrorReport}
              className="inline-flex items-center gap-1 rounded-lg border border-danger/30 bg-card px-3 py-1.5 text-xs font-medium text-danger-fg transition hover:border-danger/50"
            >
              <Download className="size-3" />
              Download error report
            </button>
          </div>
          <ul className="mt-3 grid gap-1 text-xs text-danger-fg">
            {serverErrors.slice(0, 10).map((e) => (
              <li key={`${e.rowIndex}:${e.message}`}>
                Row {e.rowIndex}: {e.message}
              </li>
            ))}
            {serverErrors.length > 10 && (
              <li className="text-muted-foreground">
                + {serverErrors.length - 10} more — see report.
              </li>
            )}
          </ul>
        </section>
      )}
    </div>
  );
}
