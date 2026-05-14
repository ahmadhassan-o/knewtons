// Class test detail / record-marks screen. Holds the entire mark grid
// as local state — typing into a cell doesn't ping the server until
// the operator clicks "Save". One bulk classTest.recordResults call
// flushes every change. Server-side validation rejects marks above
// max_marks; client-side mirrors the same rule for instant feedback.
"use client";
import * as React from "react";
import Link from "next/link";
import { format } from "date-fns";
import {
  ArrowLeft,
  BellRing,
  BellOff,
  Loader2,
  Save,
  Send,
} from "lucide-react";
import { toast } from "sonner";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@/server/routers/_app";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

type TestDetail = inferRouterOutputs<AppRouter>["classTest"]["byId"];
type Subject = TestDetail["subjects"][number];
type Student = TestDetail["roster"][number];

type CellState = {
  marks: string;
  isAbsent: boolean;
  remarks: string;
};

// Indexed by `${studentId}:${subjectId}`.
type GridState = Record<string, CellState>;

function cellKey(studentId: string, subjectId: string): string {
  return `${studentId}:${subjectId}`;
}

function initialState(detail: TestDetail): GridState {
  const state: GridState = {};
  for (const r of detail.roster) {
    for (const s of detail.subjects) {
      state[cellKey(r.id, s.id)] = {
        marks: "",
        isAbsent: false,
        remarks: "",
      };
    }
  }
  // Hydrate existing results on top.
  for (const res of detail.results) {
    const key = cellKey(res.studentId, res.classTestSubjectId);
    state[key] = {
      marks: res.marksObtained ?? "",
      isAbsent: res.isAbsent,
      remarks: res.remarks ?? "",
    };
  }
  return state;
}

export function ClassTestDetail({
  branchId,
  testId,
  canManage,
}: {
  branchId: string;
  testId: string;
  canManage: boolean;
}) {
  const q = trpc.classTest.byId.useQuery({ id: testId });
  const utils = trpc.useUtils();
  const [grid, setGrid] = React.useState<GridState | null>(null);
  const [dirty, setDirty] = React.useState(false);

  React.useEffect(() => {
    if (q.data) {
      setGrid(initialState(q.data));
      setDirty(false);
    }
  }, [q.data]);

  const recordMut = trpc.classTest.recordResults.useMutation({
    onSuccess: (res) => {
      const note = res.notifications.attempted
        ? ` ${res.notifications.sent}/${res.notifications.attempted} parent message${res.notifications.attempted === 1 ? "" : "s"} sent.`
        : "";
      toast.success(`Marks saved.${note}`);
      setDirty(false);
      utils.classTest.byId.invalidate({ id: testId });
      utils.classTest.list.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });

  if (q.isLoading || !grid) {
    return (
      <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Loading…
      </div>
    );
  }
  if (!q.data) {
    return (
      <div className="text-sm text-muted-foreground">Test not found.</div>
    );
  }

  const data = q.data;

  function updateCell(
    studentId: string,
    subjectId: string,
    patch: Partial<CellState>,
  ) {
    setGrid((g) => {
      if (!g) return g;
      const key = cellKey(studentId, subjectId);
      const next = { ...g, [key]: { ...g[key], ...patch } };
      return next;
    });
    setDirty(true);
  }

  function toggleAbsent(studentId: string, isAbsent: boolean) {
    if (!grid) return;
    setGrid((g) => {
      if (!g) return g;
      const next = { ...g };
      for (const s of data.subjects) {
        const key = cellKey(studentId, s.id);
        next[key] = {
          ...next[key],
          isAbsent,
          marks: isAbsent ? "" : next[key]?.marks ?? "",
        };
      }
      return next;
    });
    setDirty(true);
  }

  function buildPayload(snapshot: GridState): {
    studentId: string;
    subjectResults: {
      classTestSubjectId: string;
      marksObtained: number | null;
      isAbsent: boolean;
      remarks: string | null;
    }[];
  }[] {
    return data.roster.map((student) => ({
      studentId: student.id,
      subjectResults: data.subjects.map((subject) => {
        const cell =
          snapshot[cellKey(student.id, subject.id)] ??
          { marks: "", isAbsent: false, remarks: "" };
        const marksNum =
          cell.marks.trim() === ""
            ? null
            : Number(cell.marks);
        return {
          classTestSubjectId: subject.id,
          marksObtained:
            marksNum !== null && !Number.isNaN(marksNum) ? marksNum : null,
          isAbsent: cell.isAbsent,
          remarks: cell.remarks.trim() ? cell.remarks.trim() : null,
        };
      }),
    }));
  }

  function validClientSide(snapshot: GridState): {
    ok: boolean;
    firstError?: string;
  } {
    for (const student of data.roster) {
      for (const subject of data.subjects) {
        const cell = snapshot[cellKey(student.id, subject.id)];
        if (!cell || cell.isAbsent) continue;
        if (cell.marks.trim() === "") continue;
        const num = Number(cell.marks);
        if (Number.isNaN(num) || num < 0) {
          return {
            ok: false,
            firstError: `Invalid marks for ${student.firstName} ${student.lastName} in ${subject.subjectName}.`,
          };
        }
        if (num > subject.maxMarks) {
          return {
            ok: false,
            firstError: `${student.firstName} ${student.lastName}: ${subject.subjectName} marks (${num}) exceed max (${subject.maxMarks}).`,
          };
        }
      }
    }
    return { ok: true };
  }

  function onSave() {
    if (!grid) return;
    const v = validClientSide(grid);
    if (!v.ok) {
      toast.error(v.firstError ?? "Invalid marks.");
      return;
    }
    recordMut.mutate({
      classTestId: testId,
      results: buildPayload(grid),
    });
  }

  // Pre-compute roster count metrics.
  const recordedCount = (() => {
    const set = new Set<string>();
    for (const r of data.results) set.add(r.studentId);
    return set.size;
  })();

  const lastSaved = data.test.updatedAt
    ? new Date(data.test.updatedAt)
    : null;

  return (
    <div>
      <div className="mb-4">
        <Button variant="ghost" size="sm" asChild>
          <Link href={`/b/${branchId}/tests`}>
            <ArrowLeft className="size-4" /> All tests
          </Link>
        </Button>
      </div>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            {data.test.name}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {format(new Date(data.test.testDate), "PPP")} ·{" "}
            {data.class?.name ?? "—"}
            {data.section ? ` · ${data.section.name}` : " · All sections"}{" "}
            · Total {data.test.totalMarks} marks
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {recordedCount} of {data.roster.length} students recorded
            {lastSaved && (
              <>
                {" · Last saved "}
                {format(lastSaved, "PPp")}
              </>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {data.test.notifyParents ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-success-bg px-2 py-1 text-[11px] font-medium text-success-fg ring-1 ring-inset ring-success/20">
              <BellRing className="size-3" /> Notify parents
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-background-subtle px-2 py-1 text-[11px] font-medium text-muted-foreground ring-1 ring-inset ring-border-soft">
              <BellOff className="size-3" /> Parents not notified
            </span>
          )}
        </div>
      </header>

      {data.roster.length === 0 ? (
        <div className="mt-6 rounded-xl border border-border-soft bg-card p-8 text-center text-sm text-muted-foreground">
          No students in this class
          {data.section ? ` · ${data.section.name}` : ""} yet. Enrol
          students before recording marks.
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <section className="mt-5 hidden overflow-hidden rounded-xl border border-border-soft bg-card md:block">
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="sticky left-0 z-10 bg-gray-50 px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.12em] text-gray-500">
                      Roll
                    </th>
                    <th className="sticky left-12 z-10 bg-gray-50 px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.12em] text-gray-500">
                      Student
                    </th>
                    {data.subjects.map((s) => (
                      <th
                        key={s.id}
                        className="px-3 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.12em] text-gray-500"
                      >
                        {s.subjectName}{" "}
                        <span className="font-normal text-muted-foreground">
                          / {s.maxMarks}
                        </span>
                      </th>
                    ))}
                    <th className="px-3 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.12em] text-gray-500">
                      Absent
                    </th>
                    <th className="px-3 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.12em] text-gray-500">
                      Remarks
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.roster.map((student) => (
                    <DesktopRow
                      key={student.id}
                      student={student}
                      subjects={data.subjects}
                      grid={grid}
                      onCell={updateCell}
                      onAbsent={(v) => toggleAbsent(student.id, v)}
                      canManage={canManage}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Mobile cards */}
          <section className="mt-5 grid gap-2 md:hidden">
            {data.roster.map((student) => (
              <MobileCard
                key={student.id}
                student={student}
                subjects={data.subjects}
                grid={grid}
                onCell={updateCell}
                onAbsent={(v) => toggleAbsent(student.id, v)}
                canManage={canManage}
              />
            ))}
          </section>

          <div className="sticky bottom-0 mt-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-soft bg-card/95 p-3 backdrop-blur">
            <p className="text-xs text-muted-foreground">
              {dirty
                ? "Unsaved changes — click Save to write to the database."
                : "All changes saved."}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                onClick={onSave}
                disabled={!canManage || recordMut.isPending || !dirty}
              >
                {recordMut.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Save className="size-4" />
                )}
                Save all
              </Button>
              {data.test.notifyParents && (
                <Button
                  variant="action"
                  onClick={onSave}
                  disabled={!canManage || recordMut.isPending}
                  title="Save marks and dispatch SMS / WhatsApp to parents"
                >
                  {recordMut.isPending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Send className="size-4" />
                  )}
                  Save &amp; notify parents
                </Button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function DesktopRow({
  student,
  subjects,
  grid,
  onCell,
  onAbsent,
  canManage,
}: {
  student: Student;
  subjects: Subject[];
  grid: GridState;
  onCell: (
    studentId: string,
    subjectId: string,
    patch: Partial<CellState>,
  ) => void;
  onAbsent: (v: boolean) => void;
  canManage: boolean;
}) {
  // Treat the student as absent if every cell flags absent.
  const isAbsent = subjects.every(
    (s) => grid[cellKey(student.id, s.id)]?.isAbsent ?? false,
  );
  const firstRemarks =
    grid[cellKey(student.id, subjects[0]?.id ?? "")]?.remarks ?? "";

  return (
    <tr className="border-b border-gray-100 last:border-0">
      <td className="sticky left-0 z-10 bg-card px-4 py-2 text-xs text-muted-foreground">
        {student.rollNumber ?? "—"}
      </td>
      <td className="sticky left-12 z-10 bg-card px-4 py-2 text-sm font-medium text-foreground">
        {student.firstName} {student.lastName}
      </td>
      {subjects.map((s) => {
        const cell = grid[cellKey(student.id, s.id)];
        const num = cell ? Number(cell.marks) : NaN;
        const over =
          !cell?.isAbsent &&
          cell?.marks !== "" &&
          !Number.isNaN(num) &&
          num > s.maxMarks;
        return (
          <td key={s.id} className="px-3 py-2">
            <input
              type="number"
              inputMode="decimal"
              min={0}
              max={s.maxMarks}
              value={cell?.marks ?? ""}
              disabled={cell?.isAbsent || !canManage}
              onChange={(e) =>
                onCell(student.id, s.id, { marks: e.target.value })
              }
              className={cn(
                "h-9 w-20 rounded-lg border bg-card px-2 text-sm text-foreground",
                over
                  ? "border-destructive ring-2 ring-destructive/30"
                  : "border-input",
                cell?.isAbsent && "bg-background-subtle opacity-60",
              )}
              placeholder="—"
            />
          </td>
        );
      })}
      <td className="px-3 py-2">
        <input
          type="checkbox"
          checked={isAbsent}
          disabled={!canManage}
          onChange={(e) => onAbsent(e.target.checked)}
          className="size-4 rounded border-input"
        />
      </td>
      <td className="px-3 py-2">
        <input
          type="text"
          value={firstRemarks}
          disabled={!canManage}
          onChange={(e) => {
            // Remarks live at the student level for the UI but the
            // schema stores per-cell. Write the same string into the
            // first subject's row — it'll show up consistently on read.
            const first = subjects[0];
            if (first)
              onCell(student.id, first.id, { remarks: e.target.value });
          }}
          maxLength={200}
          placeholder="Optional"
          className="h-9 w-40 rounded-lg border border-input bg-card px-2 text-sm text-foreground"
        />
      </td>
    </tr>
  );
}

function MobileCard({
  student,
  subjects,
  grid,
  onCell,
  onAbsent,
  canManage,
}: {
  student: Student;
  subjects: Subject[];
  grid: GridState;
  onCell: (
    studentId: string,
    subjectId: string,
    patch: Partial<CellState>,
  ) => void;
  onAbsent: (v: boolean) => void;
  canManage: boolean;
}) {
  const isAbsent = subjects.every(
    (s) => grid[cellKey(student.id, s.id)]?.isAbsent ?? false,
  );
  const firstRemarks =
    grid[cellKey(student.id, subjects[0]?.id ?? "")]?.remarks ?? "";
  return (
    <article className="rounded-lg border border-border-soft bg-card p-3">
      <header className="flex items-baseline justify-between">
        <p className="text-sm font-semibold text-foreground">
          {student.firstName} {student.lastName}
        </p>
        <p className="text-xs text-muted-foreground">
          Roll {student.rollNumber ?? "—"}
        </p>
      </header>
      <div className="mt-3 grid gap-2">
        {subjects.map((s) => {
          const cell = grid[cellKey(student.id, s.id)];
          const num = cell ? Number(cell.marks) : NaN;
          const over =
            !cell?.isAbsent &&
            cell?.marks !== "" &&
            !Number.isNaN(num) &&
            num > s.maxMarks;
          return (
            <label key={s.id} className="flex items-center gap-2 text-sm">
              <span className="flex-1 text-foreground">
                {s.subjectName}
                <span className="ml-1 text-xs text-muted-foreground">
                  / {s.maxMarks}
                </span>
              </span>
              <input
                type="number"
                inputMode="decimal"
                min={0}
                max={s.maxMarks}
                value={cell?.marks ?? ""}
                disabled={cell?.isAbsent || !canManage}
                onChange={(e) =>
                  onCell(student.id, s.id, { marks: e.target.value })
                }
                className={cn(
                  "h-9 w-20 rounded-lg border bg-card px-2 text-sm text-foreground",
                  over
                    ? "border-destructive ring-2 ring-destructive/30"
                    : "border-input",
                  cell?.isAbsent && "bg-background-subtle opacity-60",
                )}
                placeholder="—"
              />
            </label>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <label className="inline-flex items-center gap-2 text-sm text-foreground">
          <input
            type="checkbox"
            checked={isAbsent}
            disabled={!canManage}
            onChange={(e) => onAbsent(e.target.checked)}
            className="size-4 rounded border-input"
          />
          Absent
        </label>
        <input
          type="text"
          value={firstRemarks}
          disabled={!canManage}
          onChange={(e) => {
            const first = subjects[0];
            if (first)
              onCell(student.id, first.id, { remarks: e.target.value });
          }}
          maxLength={200}
          placeholder="Remarks (optional)"
          className="h-9 flex-1 rounded-lg border border-input bg-card px-2 text-sm text-foreground"
        />
      </div>
    </article>
  );
}
