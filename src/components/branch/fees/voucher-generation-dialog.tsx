// Voucher generation wizard. Three steps inside one dialog: scope →
// preview → confirm. Backend exposes a previewGeneration mutation that
// computes per-student totals without writing; commit is a separate
// generate call carrying the final include list.
"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  Loader2,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { formatPKR } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field } from "@/components/onboarding/field";

type Scope = "all" | "class" | "section" | "student";
type Step = "scope" | "preview" | "result";

type PreviewRow = {
  student: {
    id: string;
    firstName: string;
    lastName: string;
    grNumber: string;
    classId: string | null;
    sectionId: string | null;
  };
  lines: { description: string; amount: number; concessionAmount: number }[];
  totals: { total: number; concession: number; fine: number; payable: number };
  notes: string[];
};

function defaultIssueDate(): string {
  const d = new Date();
  d.setDate(1);
  return d.toISOString().slice(0, 10);
}

function defaultDueDate(): string {
  const d = new Date();
  d.setDate(10);
  return d.toISOString().slice(0, 10);
}

function defaultCycle(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function recentCycleOptions(): { value: string; label: string }[] {
  const out: { value: string; label: string }[] = [];
  const now = new Date();
  // Six months either side of current.
  for (let offset = -3; offset <= 3; offset++) {
    const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    out.push({
      value: `${yyyy}-${mm}`,
      label: format(d, "MMMM yyyy"),
    });
  }
  return out;
}

export function VoucherGenerationDialog({
  open,
  onOpenChange,
  branchId,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  branchId: string;
}) {
  const router = useRouter();
  const utils = trpc.useUtils();
  const previewMutation = trpc.voucher.previewGeneration.useMutation();
  const generateMutation = trpc.voucher.generate.useMutation();
  const classesQuery = trpc.class.listForBranch.useQuery({ branchId });

  const [step, setStep] = React.useState<Step>("scope");
  const [cycle, setCycle] = React.useState<string>(defaultCycle());
  const [issueDate, setIssueDate] = React.useState(defaultIssueDate());
  const [dueDate, setDueDate] = React.useState(defaultDueDate());
  const [scope, setScope] = React.useState<Scope>("class");
  const [classId, setClassId] = React.useState("");
  const [sectionId, setSectionId] = React.useState("");
  const [studentSearch, setStudentSearch] = React.useState("");
  const [studentId, setStudentId] = React.useState("");
  const [previewRows, setPreviewRows] = React.useState<PreviewRow[]>([]);
  const [excluded, setExcluded] = React.useState<Set<string>>(new Set());
  const [result, setResult] = React.useState<{
    generated: number;
    skipped: number;
    errors: { studentId: string; error: string }[];
  } | null>(null);

  const studentSearchQuery = trpc.student.list.useQuery(
    {
      branchId,
      search: studentSearch || undefined,
      limit: 20,
    },
    { enabled: scope === "student" && studentSearch.length > 1 },
  );

  function reset() {
    setStep("scope");
    setCycle(defaultCycle());
    setIssueDate(defaultIssueDate());
    setDueDate(defaultDueDate());
    setScope("class");
    setClassId("");
    setSectionId("");
    setStudentSearch("");
    setStudentId("");
    setPreviewRows([]);
    setExcluded(new Set());
    setResult(null);
  }

  React.useEffect(() => {
    if (open) reset();
  }, [open]);

  const allClasses = classesQuery.data ?? [];
  const selectedClass = allClasses.find((c) => c.id === classId);
  const sections = selectedClass?.sections ?? [];
  const cycleOptions = React.useMemo(() => recentCycleOptions(), []);

  function canAdvanceFromScope(): boolean {
    if (!cycle || !issueDate || !dueDate) return false;
    if (scope === "class" && !classId) return false;
    if (scope === "section" && !sectionId) return false;
    if (scope === "student" && !studentId) return false;
    return true;
  }

  async function runPreview() {
    try {
      const res = await previewMutation.mutateAsync({
        branchId,
        cycle,
        issueDate: new Date(issueDate),
        dueDate: new Date(dueDate),
        scope,
        classId: scope === "class" ? classId : undefined,
        sectionId: scope === "section" ? sectionId : undefined,
        studentId: scope === "student" ? studentId : undefined,
      });
      setPreviewRows(res.rows as PreviewRow[]);
      // Default-exclude students that already have a voucher or no fee
      // structure.
      const initialExclude = new Set<string>();
      for (const r of res.rows) {
        if (r.lines.length === 0) initialExclude.add(r.student.id);
        if (r.notes.includes("Already has a voucher for this cycle"))
          initialExclude.add(r.student.id);
      }
      setExcluded(initialExclude);
      setStep("preview");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Preview failed");
    }
  }

  async function runGenerate() {
    try {
      const includeStudentIds = previewRows
        .filter((r) => !excluded.has(r.student.id))
        .map((r) => r.student.id);
      if (includeStudentIds.length === 0) {
        toast.error("Pick at least one student to generate.");
        return;
      }
      const res = await generateMutation.mutateAsync({
        branchId,
        cycle,
        issueDate: new Date(issueDate),
        dueDate: new Date(dueDate),
        scope,
        classId: scope === "class" ? classId : undefined,
        sectionId: scope === "section" ? sectionId : undefined,
        studentId: scope === "student" ? studentId : undefined,
        includeStudentIds,
        confirm: true,
      });
      setResult(res);
      setStep("result");
      await utils.voucher.list.invalidate({ branchId });
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Generation failed");
    }
  }

  const includedRows = previewRows.filter((r) => !excluded.has(r.student.id));
  const totalSum = includedRows.reduce((sum, r) => sum + r.totals.total, 0);
  const payableSum = includedRows.reduce((sum, r) => sum + r.totals.payable, 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Generate vouchers</DialogTitle>
          <DialogDescription>
            Step {step === "scope" ? 1 : step === "preview" ? 2 : 3} of 3 ·{" "}
            {step === "scope"
              ? "Choose scope and dates"
              : step === "preview"
                ? "Review and confirm"
                : "Done"}
          </DialogDescription>
        </DialogHeader>

        {step === "scope" && (
          <div className="grid max-h-[65vh] gap-4 overflow-y-auto pr-1">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Cycle">
                <select
                  value={cycle}
                  onChange={(e) => setCycle(e.target.value)}
                  className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
                >
                  {cycleOptions.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Issue date">
                <Input
                  type="date"
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                />
              </Field>
              <Field label="Due date">
                <Input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                />
              </Field>
            </div>

            <Field label="Scope">
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {(
                  [
                    { v: "all", label: "All students" },
                    { v: "class", label: "By class" },
                    { v: "section", label: "By section" },
                    { v: "student", label: "Single student" },
                  ] as const
                ).map((o) => (
                  <button
                    key={o.v}
                    type="button"
                    onClick={() => {
                      setScope(o.v);
                      setClassId("");
                      setSectionId("");
                      setStudentId("");
                      setStudentSearch("");
                    }}
                    className={cn(
                      "rounded-lg border px-3 py-2 text-sm font-medium transition",
                      scope === o.v
                        ? "border-primary-600 bg-primary-50 text-primary-700"
                        : "border-border-soft bg-card text-muted-foreground hover:border-primary-200",
                    )}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </Field>

            {(scope === "class" || scope === "section") && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Class">
                  <select
                    value={classId}
                    onChange={(e) => {
                      setClassId(e.target.value);
                      setSectionId("");
                    }}
                    className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
                  >
                    <option value="">Select a class…</option>
                    {allClasses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </Field>
                {scope === "section" && (
                  <Field label="Section">
                    <select
                      value={sectionId}
                      onChange={(e) => setSectionId(e.target.value)}
                      disabled={!classId}
                      className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 disabled:opacity-50"
                    >
                      <option value="">
                        {classId ? "Select a section…" : "Pick class first"}
                      </option>
                      {sections.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}
              </div>
            )}

            {scope === "student" && (
              <Field label="Student">
                <Input
                  placeholder="Search name or GR number…"
                  value={studentSearch}
                  onChange={(e) => {
                    setStudentSearch(e.target.value);
                    setStudentId("");
                  }}
                />
                {studentSearch.length > 1 && studentSearchQuery.data && (
                  <ul className="mt-2 grid gap-1 rounded-lg border border-border-soft bg-card p-1">
                    {studentSearchQuery.data.rows.map((r) => (
                      <li key={r.student.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setStudentId(r.student.id);
                            setStudentSearch(
                              `${r.student.firstName} ${r.student.lastName} (${r.student.grNumber})`,
                            );
                          }}
                          className={cn(
                            "flex w-full items-center justify-between rounded px-2 py-1 text-sm hover:bg-primary-50",
                            studentId === r.student.id && "bg-primary-50",
                          )}
                        >
                          <span>
                            {r.student.firstName} {r.student.lastName}
                          </span>
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {r.student.grNumber}
                          </span>
                        </button>
                      </li>
                    ))}
                    {studentSearchQuery.data.rows.length === 0 && (
                      <li className="px-2 py-1.5 text-xs text-muted-foreground">
                        No matches.
                      </li>
                    )}
                  </ul>
                )}
              </Field>
            )}
          </div>
        )}

        {step === "preview" && (
          <div className="grid max-h-[65vh] gap-3 overflow-y-auto pr-1">
            <div className="rounded-lg border border-border-soft bg-background-subtle/40 px-3 py-2 text-xs">
              <strong>{includedRows.length}</strong> students,{" "}
              <strong>{formatPKR(totalSum)}</strong> total ·{" "}
              <strong>{formatPKR(payableSum)}</strong> payable
            </div>
            <div className="overflow-hidden rounded-xl border border-border-soft">
              <table className="w-full text-xs">
                <thead className="bg-background-subtle">
                  <tr>
                    <th className="w-10 px-2 py-2"></th>
                    <th className="px-2 py-2 text-left font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                      Student
                    </th>
                    <th className="px-2 py-2 text-left font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                      Lines
                    </th>
                    <th className="px-2 py-2 text-right font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                      Total
                    </th>
                    <th className="px-2 py-2 text-right font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                      Concession
                    </th>
                    <th className="px-2 py-2 text-right font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                      Payable
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {previewRows.map((r) => {
                    const blocked =
                      r.lines.length === 0 ||
                      r.notes.includes("Already has a voucher for this cycle");
                    const isExcluded = excluded.has(r.student.id);
                    return (
                      <tr
                        key={r.student.id}
                        className={cn(
                          "border-b border-border-soft last:border-b-0",
                          blocked && "bg-warning-bg/40",
                        )}
                      >
                        <td className="px-2 py-2">
                          <input
                            type="checkbox"
                            checked={!isExcluded && !blocked}
                            disabled={blocked}
                            onChange={(e) => {
                              const next = new Set(excluded);
                              if (e.target.checked) next.delete(r.student.id);
                              else next.add(r.student.id);
                              setExcluded(next);
                            }}
                            className="size-3.5 rounded border-input accent-primary-600"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <div className="flex flex-col">
                            <span className="font-medium text-foreground">
                              {r.student.firstName} {r.student.lastName}
                            </span>
                            <span className="font-mono text-[10px] text-muted-foreground">
                              {r.student.grNumber}
                            </span>
                            {r.notes.length > 0 && (
                              <span className="mt-1 inline-flex items-center gap-1 text-[10px] text-warning-fg">
                                <AlertTriangle className="size-3" />
                                {r.notes.join(" · ")}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-2 py-2 text-muted-foreground">
                          {r.lines.length === 0
                            ? "—"
                            : r.lines.map((l) => l.description).join(", ")}
                        </td>
                        <td className="px-2 py-2 text-right tabular-nums">
                          {formatPKR(r.totals.total)}
                        </td>
                        <td className="px-2 py-2 text-right tabular-nums">
                          {formatPKR(r.totals.concession)}
                        </td>
                        <td className="px-2 py-2 text-right font-medium tabular-nums">
                          {formatPKR(r.totals.payable)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {step === "result" && result && (
          <div className="grid place-items-center gap-3 px-2 py-6 text-center">
            <div className="grid size-12 place-items-center rounded-full bg-success-bg text-success-fg">
              <CheckCircle2 className="size-6" />
            </div>
            <h3 className="text-base font-semibold text-foreground">
              Generated {result.generated} voucher
              {result.generated === 1 ? "" : "s"}
            </h3>
            <p className="text-xs text-muted-foreground">
              {result.skipped > 0
                ? `${result.skipped} student${result.skipped === 1 ? "" : "s"} skipped (already had a voucher or no fee structure).`
                : "No skipped students."}
            </p>
            {result.errors.length > 0 && (
              <details className="mt-2 w-full rounded-lg border border-warning/30 bg-warning-bg/40 px-3 py-2 text-xs text-foreground">
                <summary className="cursor-pointer font-medium">
                  {result.errors.length} error
                  {result.errors.length === 1 ? "" : "s"}
                </summary>
                <ul className="mt-2 grid gap-1">
                  {result.errors.map((e) => (
                    <li
                      key={e.studentId}
                      className="rounded bg-card px-2 py-1 font-mono"
                    >
                      {e.studentId}: {e.error}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        )}

        <DialogFooter className="-mx-4 -mb-4 px-4 py-3">
          {step === "scope" && (
            <>
              <Button variant="ghost" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button
                variant="action"
                onClick={runPreview}
                disabled={!canAdvanceFromScope() || previewMutation.isPending}
              >
                {previewMutation.isPending && (
                  <Loader2 className="size-4 animate-spin" />
                )}
                Preview
                <ChevronRight className="size-4" />
              </Button>
            </>
          )}
          {step === "preview" && (
            <>
              <Button variant="ghost" onClick={() => setStep("scope")}>
                <ChevronLeft className="size-4" /> Back
              </Button>
              <Button
                variant="action"
                onClick={runGenerate}
                disabled={
                  generateMutation.isPending || includedRows.length === 0
                }
              >
                {generateMutation.isPending && (
                  <Loader2 className="size-4 animate-spin" />
                )}
                Generate {includedRows.length} voucher
                {includedRows.length === 1 ? "" : "s"} for {formatPKR(payableSum)}
              </Button>
            </>
          )}
          {step === "result" && (
            <Button variant="action" onClick={() => onOpenChange(false)}>
              Done
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
