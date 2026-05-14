// Test rollup grid — sits below the marks grid in the marks-entry
// screen. For the active class + subject, lists every student with the
// auto-computed test totals from class_test_results in this exam's
// academic term. Each cell can be flipped to a manual override; saving
// upserts the override rows and re-fetches the rollup.
//
// Off entirely when the branch has tests_rollup_enabled = false.
"use client";
import * as React from "react";
import { toast } from "sonner";
import { Loader2, Save, RotateCcw } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

type RollupRow = {
  studentId: string;
  classId: string;
  subjectId: string;
  subjectName: string;
  autoTotalMarks: number;
  autoObtainedMarks: number;
  overrideId: string | null;
  isManualOverride: boolean;
  overrideTotalMarks: number | null;
  overrideObtainedMarks: number | null;
};

type StudentMeta = {
  id: string;
  firstName: string;
  lastName: string;
  rollNumber: number | null;
};

type Buffer = Record<
  string,
  {
    total: string;
    obtained: string;
    isManual: boolean;
  }
>;

export function TestRollupGrid({
  examId,
  classId,
  subjectId,
  subjectName,
  students,
  canEdit,
}: {
  examId: string;
  classId: string;
  subjectId: string;
  subjectName: string;
  students: StudentMeta[];
  canEdit: boolean;
}) {
  const utils = trpc.useUtils();
  const rollupQuery = trpc.exam.computeTestRollup.useQuery({ examId });
  const save = trpc.exam.saveTestRollup.useMutation();

  const rows = React.useMemo<RollupRow[]>(() => {
    if (!rollupQuery.data) return [];
    return rollupQuery.data.rows.filter(
      (r) => r.classId === classId && r.subjectId === subjectId,
    );
  }, [rollupQuery.data, classId, subjectId]);

  const [buffer, setBuffer] = React.useState<Buffer>({});

  React.useEffect(() => {
    if (rows.length === 0) {
      setBuffer({});
      return;
    }
    const next: Buffer = {};
    for (const r of rows) {
      next[r.studentId] = {
        total: r.isManualOverride
          ? String(r.overrideTotalMarks ?? 0)
          : String(r.autoTotalMarks),
        obtained: r.isManualOverride
          ? String(r.overrideObtainedMarks ?? 0)
          : String(r.autoObtainedMarks),
        isManual: r.isManualOverride,
      };
    }
    setBuffer(next);
  }, [rows]);

  if (!rollupQuery.data) {
    return (
      <section className="mt-5 rounded-xl border border-border-soft bg-card p-4">
        <Skeleton className="h-24" />
      </section>
    );
  }

  // Hidden when the branch has disabled rollups OR when the exam has no
  // subjects (computeTestRollup short-circuits). Empty rows also imply
  // no roster — render nothing rather than an empty card.
  if (!rollupQuery.data.rollupEnabled) return null;
  if (rows.length === 0) return null;

  function setField(
    studentId: string,
    field: "total" | "obtained",
    value: string,
  ) {
    setBuffer((cur) => {
      const existing = cur[studentId] ?? {
        total: "0",
        obtained: "0",
        isManual: false,
      };
      // Editing a value implies the operator wants this cell as manual
      // override; only "Reset to auto" can flip it back.
      return {
        ...cur,
        [studentId]: { ...existing, [field]: value, isManual: true },
      };
    });
  }

  function resetRow(studentId: string) {
    const auto = rows.find((r) => r.studentId === studentId);
    if (!auto) return;
    setBuffer((cur) => ({
      ...cur,
      [studentId]: {
        total: String(auto.autoTotalMarks),
        obtained: String(auto.autoObtainedMarks),
        isManual: false,
      },
    }));
  }

  async function onSave() {
    const payload = rows.map((r) => {
      const b = buffer[r.studentId];
      const totalRaw = b?.total ?? String(r.autoTotalMarks);
      const obtainedRaw = b?.obtained ?? String(r.autoObtainedMarks);
      const total = Number(totalRaw);
      const obtained = Number(obtainedRaw);
      return {
        studentId: r.studentId,
        subjectId: r.subjectId,
        subjectName: r.subjectName,
        testTotalMarks: Number.isFinite(total) ? total : 0,
        testObtainedMarks: Number.isFinite(obtained) ? obtained : 0,
        isManualOverride: !!b?.isManual,
      };
    });
    try {
      const res = await save.mutateAsync({ examId, rows: payload });
      toast.success(
        `Saved ${res.saved} override${res.saved === 1 ? "" : "s"}` +
          (res.cleared > 0 ? `, reset ${res.cleared} to auto` : ""),
      );
      await utils.exam.computeTestRollup.invalidate({ examId });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save rollup.");
    }
  }

  const studentMeta = new Map(students.map((s) => [s.id, s]));
  const weightPercent = rollupQuery.data.weightPercent;

  return (
    <section className="mt-5 overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border-soft bg-background-subtle/40 px-5 py-3">
        <div>
          <h3 className="text-sm font-semibold text-foreground">
            Test rollup — {subjectName}
          </h3>
          <p className="text-xs text-muted-foreground">
            Auto-computed from class tests in this exam's term. Edit any cell
            to override. Tests contribute {weightPercent}% to combined total.
          </p>
        </div>
        {canEdit && (
          <Button variant="action" onClick={onSave} disabled={save.isPending}>
            {save.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            Save rollup
          </Button>
        )}
      </header>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-border-soft text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
            <tr>
              <th className="px-5 py-2.5 text-left font-semibold">Roll</th>
              <th className="px-3 py-2.5 text-left font-semibold">Name</th>
              <th className="px-3 py-2.5 text-right font-semibold">
                Test obtained
              </th>
              <th className="px-3 py-2.5 text-right font-semibold">
                Test total
              </th>
              <th className="px-3 py-2.5 text-center font-semibold">Source</th>
              <th className="px-5 py-2.5 text-right font-semibold">Reset</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const meta = studentMeta.get(r.studentId);
              const b = buffer[r.studentId] ?? {
                total: String(r.autoTotalMarks),
                obtained: String(r.autoObtainedMarks),
                isManual: r.isManualOverride,
              };
              return (
                <tr
                  key={r.studentId}
                  className="border-b border-border-soft last:border-b-0 transition hover:bg-primary-50/30"
                >
                  <td className="px-5 py-1.5 align-middle tabular-nums text-muted-foreground">
                    {meta?.rollNumber ?? "—"}
                  </td>
                  <td className="px-3 py-1.5 align-middle font-medium text-foreground">
                    {meta ? `${meta.firstName} ${meta.lastName}` : "—"}
                  </td>
                  <td className="px-3 py-1.5 align-middle text-right">
                    <input
                      type="number"
                      min={0}
                      step="0.5"
                      value={b.obtained}
                      onChange={(e) =>
                        setField(r.studentId, "obtained", e.target.value)
                      }
                      disabled={!canEdit}
                      className="h-8 w-20 rounded border border-input bg-card px-2 text-right text-xs"
                    />
                  </td>
                  <td className="px-3 py-1.5 align-middle text-right">
                    <input
                      type="number"
                      min={0}
                      step="0.5"
                      value={b.total}
                      onChange={(e) =>
                        setField(r.studentId, "total", e.target.value)
                      }
                      disabled={!canEdit}
                      className="h-8 w-20 rounded border border-input bg-card px-2 text-right text-xs"
                    />
                  </td>
                  <td className="px-3 py-1.5 text-center align-middle">
                    <span
                      className={cn(
                        "inline-flex rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em]",
                        b.isManual
                          ? "bg-warning-bg text-warning-fg"
                          : "bg-background-subtle text-muted-foreground",
                      )}
                    >
                      {b.isManual ? "Manual" : "Auto"}
                    </span>
                  </td>
                  <td className="px-5 py-1.5 text-right align-middle">
                    <button
                      type="button"
                      onClick={() => resetRow(r.studentId)}
                      disabled={!canEdit || !b.isManual}
                      className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground disabled:opacity-40"
                    >
                      <RotateCcw className="size-3" />
                      Reset
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
