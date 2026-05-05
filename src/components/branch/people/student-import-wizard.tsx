// 5-step CSV bulk-import wizard for students. Steps:
//   1) Upload — drag/drop or click; client-side parse via papaparse.
//   2) Map columns — auto-suggested, user can override.
//   3) Preview & validate — server-side row validation, color-coded.
//   4) Importing — progress bar while server inserts in chunks.
//   5) Done — counts, errors, links to next steps.
"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Papa from "papaparse";
import { motion, AnimatePresence } from "framer-motion";
import {
  Upload,
  Download,
  FileSpreadsheet,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  AlertOctagon,
  ChevronLeft,
  ChevronRight,
  Users,
  X,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  CSV_TEMPLATE_HEADERS,
  CSV_TEMPLATE_EXAMPLE,
  TARGET_FIELDS,
  type TargetFieldKey,
  autoMapHeader,
} from "@/lib/import-schemas";

type Step = "upload" | "map" | "preview" | "importing" | "done";

const REQUIRED_TARGETS: TargetFieldKey[] = TARGET_FIELDS.filter(
  (f) => f.required,
).map((f) => f.key);

const MAX_BYTES = 5 * 1024 * 1024;

type RowResult = {
  rowIndex: number;
  status: "valid" | "warning" | "error";
  issues: string[];
};

export function StudentImportWizard({ branchId }: { branchId: string }) {
  const router = useRouter();
  const validate = trpc.student.validateImportBatch.useMutation();
  const commit = trpc.student.commitImportBatch.useMutation();

  const [step, setStep] = React.useState<Step>("upload");
  const [parseError, setParseError] = React.useState<string | null>(null);
  const [headers, setHeaders] = React.useState<string[]>([]);
  const [rawRows, setRawRows] = React.useState<Record<string, string>[]>([]);
  const [mapping, setMapping] = React.useState<
    Record<string, TargetFieldKey | "">
  >({});
  const [validationResults, setValidationResults] = React.useState<RowResult[]>(
    [],
  );
  const [selected, setSelected] = React.useState<Set<number>>(new Set());
  const [importResult, setImportResult] = React.useState<{
    imported: number;
    siblingMatches: number;
    errors: { rowIndex: number; error: string }[];
  } | null>(null);

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [dragOver, setDragOver] = React.useState(false);

  function downloadTemplate() {
    const lines = [
      CSV_TEMPLATE_HEADERS.join(","),
      CSV_TEMPLATE_EXAMPLE.map((v) =>
        /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v,
      ).join(","),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "knewton-students-template.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function handleFile(file: File) {
    setParseError(null);
    if (file.size > MAX_BYTES) {
      setParseError("File is larger than 5 MB.");
      return;
    }
    if (!/\.csv$/i.test(file.name) && file.type !== "text/csv") {
      setParseError("File must be a .csv");
      return;
    }
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (res) => {
        if (res.errors.length > 0) {
          const e = res.errors[0];
          setParseError(`Parse error on row ${e.row ?? "?"}: ${e.message}`);
          return;
        }
        const fields = (res.meta.fields ?? []).filter((f) => !!f);
        if (fields.length === 0) {
          setParseError("No columns found in CSV.");
          return;
        }
        const rows = res.data.filter((r) => Object.keys(r).length > 0);
        if (rows.length === 0) {
          setParseError("No data rows found.");
          return;
        }
        const initialMapping: Record<string, TargetFieldKey | ""> = {};
        for (const h of fields) {
          initialMapping[h] = autoMapHeader(h) ?? "";
        }
        setHeaders(fields);
        setRawRows(rows);
        setMapping(initialMapping);
        setStep("map");
      },
      error: (err) => {
        setParseError(err.message);
      },
    });
  }

  const mappingErrors = React.useMemo(() => {
    const used = new Set<string>();
    for (const v of Object.values(mapping)) if (v) used.add(v);
    return REQUIRED_TARGETS.filter((t) => !used.has(t));
  }, [mapping]);

  function buildMappedRows(): Record<string, string>[] {
    return rawRows.map((src) => {
      const out: Record<string, string> = {};
      for (const h of headers) {
        const target = mapping[h];
        if (!target) continue;
        out[target] = src[h] ?? "";
      }
      return out;
    });
  }

  async function handleValidate() {
    const mapped = buildMappedRows();
    try {
      const res = await validate.mutateAsync({ branchId, rows: mapped });
      setValidationResults(res.results);
      const next = new Set<number>();
      for (const r of res.results) {
        if (r.status !== "error") next.add(r.rowIndex);
      }
      setSelected(next);
      setStep("preview");
    } catch (e) {
      setParseError(e instanceof Error ? e.message : "Validation failed");
    }
  }

  async function handleCommit() {
    setStep("importing");
    const mapped = buildMappedRows();
    const selectedRows = Array.from(selected)
      .sort((a, b) => a - b)
      .map((idx) => mapped[idx]);
    try {
      const res = await commit.mutateAsync({
        branchId,
        rows: selectedRows,
      });
      setImportResult(res);
      setStep("done");
    } catch (e) {
      setParseError(e instanceof Error ? e.message : "Import failed");
      setStep("preview");
    }
  }

  function reset() {
    setStep("upload");
    setHeaders([]);
    setRawRows([]);
    setMapping({});
    setValidationResults([]);
    setSelected(new Set());
    setImportResult(null);
    setParseError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  return (
    <div className="grid gap-6">
      <Stepper step={step} />

      <AnimatePresence mode="wait">
        {step === "upload" && (
          <motion.div
            key="upload"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="grid gap-4"
          >
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                const file = e.dataTransfer.files?.[0];
                if (file) handleFile(file);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={cn(
                "grid cursor-pointer place-items-center gap-3 rounded-2xl border-2 border-dashed bg-card px-6 py-14 text-center transition",
                dragOver
                  ? "border-primary-600 bg-primary-50/40"
                  : "border-border-soft hover:border-primary-300 hover:bg-primary-50/20",
              )}
            >
              <div className="grid size-12 place-items-center rounded-full bg-primary-100 text-primary-700">
                <Upload className="size-5" />
              </div>
              <div>
                <p className="text-sm font-medium text-foreground">
                  Click to select or drop a CSV here
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Up to 5 MB. We&apos;ll guide you through column mapping and
                  preview the data.
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFile(file);
                }}
              />
            </div>
            {parseError && (
              <p className="rounded-lg border border-danger/30 bg-danger-bg px-3 py-2 text-sm text-danger-fg">
                {parseError}
              </p>
            )}
            <div className="flex items-center justify-between rounded-xl border border-border-soft bg-background-subtle/40 px-4 py-3">
              <div className="flex items-center gap-3">
                <FileSpreadsheet className="size-5 text-primary-700" />
                <div className="text-sm">
                  <p className="font-medium text-foreground">
                    Need a starting point?
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Download a CSV template with all the columns and one
                    example row.
                  </p>
                </div>
              </div>
              <Button variant="ghost" size="sm" onClick={downloadTemplate}>
                <Download className="size-4" /> Download template
              </Button>
            </div>
          </motion.div>
        )}

        {step === "map" && (
          <motion.div
            key="map"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="grid gap-4"
          >
            <header className="flex flex-col gap-1">
              <h2 className="text-base font-semibold text-foreground">
                Map your columns
              </h2>
              <p className="text-xs text-muted-foreground">
                We auto-suggested matches based on your CSV headers. Adjust as
                needed.
              </p>
            </header>
            <div className="overflow-hidden rounded-xl border border-border-soft bg-card">
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 border-b border-border-soft bg-background-subtle px-4 py-2 text-xs font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                <span>Source column</span>
                <span aria-hidden />
                <span>Maps to Knewton field</span>
              </div>
              {headers.map((h) => {
                const value = mapping[h] ?? "";
                return (
                  <div
                    key={h}
                    className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 border-b border-border-soft px-4 py-2.5 last:border-b-0"
                  >
                    <span className="truncate text-sm font-medium text-foreground">
                      {h}
                    </span>
                    <ChevronRight className="size-4 text-tertiary-foreground" />
                    <select
                      value={value}
                      onChange={(e) =>
                        setMapping((m) => ({
                          ...m,
                          [h]: e.target.value as TargetFieldKey | "",
                        }))
                      }
                      className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
                    >
                      <option value="">— Skip —</option>
                      {TARGET_FIELDS.map((f) => (
                        <option key={f.key} value={f.key}>
                          {f.label}
                          {f.required ? " *" : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
            {mappingErrors.length > 0 && (
              <p className="rounded-lg border border-warning/30 bg-warning-bg px-3 py-2 text-sm text-warning-fg">
                Required field
                {mappingErrors.length === 1 ? "" : "s"} not yet mapped:{" "}
                {mappingErrors
                  .map(
                    (k) =>
                      TARGET_FIELDS.find((f) => f.key === k)?.label ?? k,
                  )
                  .join(", ")}
              </p>
            )}
            <div className="flex items-center justify-between">
              <Button variant="ghost" onClick={reset}>
                <ChevronLeft className="size-4" /> Start over
              </Button>
              <Button
                variant="action"
                disabled={mappingErrors.length > 0 || validate.isPending}
                onClick={handleValidate}
              >
                {validate.isPending && (
                  <Loader2 className="size-4 animate-spin" />
                )}
                Continue
                <ChevronRight className="size-4" />
              </Button>
            </div>
          </motion.div>
        )}

        {step === "preview" && (
          <motion.div
            key="preview"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="grid gap-4"
          >
            <PreviewTable
              rows={rawRows}
              headers={headers}
              mapping={mapping}
              results={validationResults}
              selected={selected}
              onToggle={(idx) => {
                const next = new Set(selected);
                if (next.has(idx)) next.delete(idx);
                else next.add(idx);
                setSelected(next);
              }}
              onSelectAllValid={() => {
                const next = new Set<number>();
                for (const r of validationResults)
                  if (r.status !== "error") next.add(r.rowIndex);
                setSelected(next);
              }}
              onClear={() => setSelected(new Set())}
            />
            <PreviewSummary
              results={validationResults}
              selected={selected}
            />
            <div className="flex items-center justify-between">
              <Button variant="ghost" onClick={() => setStep("map")}>
                <ChevronLeft className="size-4" /> Back
              </Button>
              <Button
                variant="action"
                disabled={selected.size === 0 || commit.isPending}
                onClick={handleCommit}
              >
                {commit.isPending && (
                  <Loader2 className="size-4 animate-spin" />
                )}
                Import {selected.size} student
                {selected.size === 1 ? "" : "s"}
              </Button>
            </div>
          </motion.div>
        )}

        {step === "importing" && (
          <motion.div
            key="importing"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="grid place-items-center rounded-2xl border border-border-soft bg-card px-6 py-16 text-center"
          >
            <div className="grid size-14 place-items-center rounded-full bg-primary-100 text-primary-700">
              <Loader2 className="size-6 animate-spin" />
            </div>
            <h3 className="mt-4 text-base font-semibold text-foreground">
              Importing students…
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Importing {selected.size} of {selected.size}…
            </p>
            <div className="mt-4 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-background-subtle">
              <motion.div
                className="h-full bg-primary-600"
                initial={{ width: "0%" }}
                animate={{ width: ["0%", "60%", "85%", "95%"] }}
                transition={{ duration: 4, ease: "easeInOut" }}
              />
            </div>
          </motion.div>
        )}

        {step === "done" && importResult && (
          <motion.div
            key="done"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="grid gap-4"
          >
            <div className="rounded-2xl border border-border-soft bg-card px-6 py-10 text-center">
              <div className="mx-auto grid size-14 place-items-center rounded-full bg-success-bg text-success-fg">
                <CheckCircle2 className="size-7" />
              </div>
              <h2 className="mt-4 text-lg font-semibold text-foreground">
                Imported {importResult.imported} student
                {importResult.imported === 1 ? "" : "s"}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {importResult.siblingMatches > 0
                  ? `${importResult.siblingMatches} guardian${
                      importResult.siblingMatches === 1 ? "" : "s"
                    } matched siblings already in the system.`
                  : "No sibling matches detected."}
              </p>
              <div className="mt-5 flex items-center justify-center gap-2">
                <Button asChild variant="action">
                  <Link href={`/b/${branchId}/people/students`}>
                    <Users className="size-4" /> Go to student list
                  </Link>
                </Button>
                <Button variant="ghost" onClick={reset}>
                  <Upload className="size-4" /> Import another CSV
                </Button>
              </div>
            </div>

            {importResult.errors.length > 0 && (
              <details className="rounded-xl border border-warning/30 bg-warning-bg/40 px-4 py-3">
                <summary className="cursor-pointer text-sm font-medium text-foreground">
                  {importResult.errors.length} row
                  {importResult.errors.length === 1 ? "" : "s"} failed during
                  import
                </summary>
                <ul className="mt-3 grid gap-1.5 text-xs">
                  {importResult.errors.map((e) => (
                    <li
                      key={e.rowIndex}
                      className="rounded bg-card px-2 py-1.5 font-mono text-foreground"
                    >
                      Row {e.rowIndex + 1}: {e.error}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <p className="text-center text-xs text-muted-foreground">
        Need to cancel?{" "}
        <button
          type="button"
          onClick={() => router.push(`/b/${branchId}/people/students`)}
          className="font-medium text-primary-700 hover:underline"
        >
          Back to student list
        </button>
      </p>
    </div>
  );
}

function Stepper({ step }: { step: Step }) {
  const steps: { id: Step; label: string }[] = [
    { id: "upload", label: "Upload" },
    { id: "map", label: "Map" },
    { id: "preview", label: "Preview" },
    { id: "importing", label: "Import" },
    { id: "done", label: "Done" },
  ];
  const activeIdx = steps.findIndex((s) => s.id === step);
  return (
    <ol className="grid grid-cols-5 gap-2">
      {steps.map((s, i) => {
        const done = i < activeIdx;
        const active = i === activeIdx;
        return (
          <li
            key={s.id}
            className={cn(
              "flex flex-col items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.1em]",
              done || active
                ? "text-primary-700"
                : "text-muted-foreground",
            )}
          >
            <span
              className={cn(
                "flex h-1.5 w-full overflow-hidden rounded-full bg-background-subtle",
              )}
            >
              <motion.span
                className={cn(
                  "h-full rounded-full",
                  done || active ? "bg-primary-600" : "bg-transparent",
                )}
                initial={false}
                animate={{ width: done ? "100%" : active ? "50%" : "0%" }}
                transition={{ duration: 0.3 }}
              />
            </span>
            <span className="hidden sm:inline">{s.label}</span>
          </li>
        );
      })}
    </ol>
  );
}

function PreviewTable({
  rows,
  headers,
  mapping,
  results,
  selected,
  onToggle,
  onSelectAllValid,
  onClear,
}: {
  rows: Record<string, string>[];
  headers: string[];
  mapping: Record<string, TargetFieldKey | "">;
  results: RowResult[];
  selected: Set<number>;
  onToggle: (idx: number) => void;
  onSelectAllValid: () => void;
  onClear: () => void;
}) {
  const mappedHeaders = headers.filter((h) => !!mapping[h]);
  return (
    <div className="overflow-hidden rounded-xl border border-border-soft bg-card">
      <header className="flex items-center justify-between border-b border-border-soft px-4 py-2.5 text-xs">
        <span className="font-medium text-muted-foreground">
          {results.length} row{results.length === 1 ? "" : "s"} parsed
        </span>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="xs" onClick={onSelectAllValid}>
            Select all valid
          </Button>
          <Button variant="ghost" size="xs" onClick={onClear}>
            <X className="size-3" /> Clear
          </Button>
        </div>
      </header>
      <div className="max-h-[420px] overflow-auto">
        <table className="w-full text-xs">
          <thead className="sticky top-0 bg-card text-left">
            <tr>
              <th className="w-9 border-b border-border-soft px-2 py-2"></th>
              <th className="w-9 border-b border-border-soft px-2 py-2 font-semibold text-muted-foreground">
                #
              </th>
              <th className="w-28 border-b border-border-soft px-2 py-2 font-semibold text-muted-foreground">
                Status
              </th>
              {mappedHeaders.map((h) => (
                <th
                  key={h}
                  className="border-b border-border-soft px-2 py-2 font-semibold text-muted-foreground"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {results.map((r) => {
              const row = rows[r.rowIndex];
              const isSelected = selected.has(r.rowIndex);
              const tone =
                r.status === "valid"
                  ? "bg-success-bg/30"
                  : r.status === "warning"
                    ? "bg-warning-bg/40"
                    : "bg-danger-bg/40";
              return (
                <tr
                  key={r.rowIndex}
                  className={cn(
                    "border-b border-border-soft last:border-b-0",
                    tone,
                  )}
                >
                  <td className="px-2 py-2">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      disabled={r.status === "error"}
                      onChange={() => onToggle(r.rowIndex)}
                      className="size-3.5 rounded border-input accent-primary-600"
                    />
                  </td>
                  <td className="px-2 py-2 font-mono text-muted-foreground">
                    {r.rowIndex + 1}
                  </td>
                  <td className="px-2 py-2">
                    <StatusChip
                      status={r.status}
                      issues={r.issues}
                    />
                  </td>
                  {mappedHeaders.map((h) => (
                    <td
                      key={h}
                      className="max-w-[180px] truncate px-2 py-2 text-foreground"
                    >
                      {row?.[h] ?? ""}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StatusChip({
  status,
  issues,
}: {
  status: RowResult["status"];
  issues: string[];
}) {
  const meta =
    status === "valid"
      ? {
          label: "Valid",
          className:
            "bg-success-bg text-success-fg ring-success/20",
          icon: <CheckCircle2 className="size-3" />,
        }
      : status === "warning"
        ? {
            label: "Warning",
            className: "bg-warning-bg text-warning-fg ring-warning/20",
            icon: <AlertTriangle className="size-3" />,
          }
        : {
            label: "Error",
            className: "bg-danger-bg text-danger-fg ring-danger/20",
            icon: <AlertOctagon className="size-3" />,
          };
  return (
    <span className="group/issue relative inline-flex items-center">
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ring-1 ring-inset",
          meta.className,
        )}
      >
        {meta.icon}
        {meta.label}
      </span>
      {issues.length > 0 && (
        <span className="pointer-events-none absolute left-0 top-full z-10 mt-1 hidden w-72 rounded-lg border border-border-soft bg-card p-2 text-[11px] text-muted-foreground shadow-md group-hover/issue:block">
          <ul className="grid gap-1">
            {issues.map((i, idx) => (
              <li key={idx}>• {i}</li>
            ))}
          </ul>
        </span>
      )}
    </span>
  );
}

function PreviewSummary({
  results,
  selected,
}: {
  results: RowResult[];
  selected: Set<number>;
}) {
  const counts = { valid: 0, warning: 0, error: 0 };
  for (const r of results) counts[r.status] += 1;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-soft bg-background-subtle/40 px-4 py-3 text-sm">
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <Pill tone="success" label={`${counts.valid} valid`} />
        <Pill tone="warning" label={`${counts.warning} warnings`} />
        <Pill tone="danger" label={`${counts.error} errors`} />
      </div>
      <span className="text-xs font-medium text-foreground">
        Importing {selected.size} student{selected.size === 1 ? "" : "s"}
      </span>
    </div>
  );
}

function Pill({
  tone,
  label,
}: {
  tone: "success" | "warning" | "danger";
  label: string;
}) {
  const cls =
    tone === "success"
      ? "bg-success-bg text-success-fg"
      : tone === "warning"
        ? "bg-warning-bg text-warning-fg"
        : "bg-danger-bg text-danger-fg";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium",
        cls,
      )}
    >
      {label}
    </span>
  );
}
