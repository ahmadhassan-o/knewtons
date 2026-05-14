// Marks entry grid. Excel-style — type a number, tab to next student.
// Data is buffered locally and saved in a single bulkEnterMarks call
// per "Save" click; we don't auto-save on every keystroke because a
// single typo + accidental tab would persist invalid marks. Save
// validates max-marks server-side too.
"use client";
import * as React from "react";
import { toast } from "sonner";
import {
  Loader2,
  Save,
  CheckCircle2,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { TestRollupGrid } from "./test-rollup-grid";

type ExamSubjectRow = {
  examSubject: {
    id: string;
    classId: string;
    subjectId: string;
    maxMarks: number;
    passingMarks: number;
    weightInTotal: string;
    examDate: string | null;
  };
  subject: { id: string; name: string; code: string };
  class: { id: string; name: string };
};

type Buffer = Record<
  string,
  { marks: string; isAbsent: boolean; remarks: string }
>;

export function MarksEntry({
  branchId,
  examId,
  examSubjects,
  canMark,
  statusLabel,
}: {
  branchId: string;
  examId: string;
  examSubjects: ExamSubjectRow[];
  canMark: boolean;
  statusLabel: string;
}) {
  void branchId;

  const utils = trpc.useUtils();
  const classes = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const r of examSubjects) map.set(r.class.id, r.class.name);
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [examSubjects]);

  const [classId, setClassId] = React.useState<string>("");
  const [subjectId, setSubjectId] = React.useState<string>("");

  React.useEffect(() => {
    if (!classId && classes[0]) setClassId(classes[0].id);
  }, [classId, classes]);

  const subjectsInClass = React.useMemo(
    () =>
      examSubjects
        .filter((r) => r.class.id === classId)
        .map((r) => ({
          id: r.subject.id,
          name: r.subject.name,
          examSubjectId: r.examSubject.id,
        })),
    [examSubjects, classId],
  );
  React.useEffect(() => {
    if (
      classId &&
      subjectsInClass[0] &&
      !subjectsInClass.find((s) => s.id === subjectId)
    ) {
      setSubjectId(subjectsInClass[0].id);
    }
  }, [classId, subjectsInClass, subjectId]);

  const grid = trpc.marks.getMarksGrid.useQuery(
    {
      examId,
      classId,
      subjectId: subjectId || undefined,
    },
    { enabled: !!classId && !!subjectId },
  );
  const bulkEnter = trpc.marks.bulkEnterMarks.useMutation();

  const examSubject = grid.data?.examSubjects[0]?.examSubject;
  const maxMarks = examSubject?.maxMarks ?? 100;

  // Local buffer keyed by studentId. Initialised from server state on
  // every grid load.
  const [buffer, setBuffer] = React.useState<Buffer>({});
  React.useEffect(() => {
    if (!grid.data || !examSubject) return;
    const next: Buffer = {};
    for (const s of grid.data.students) {
      const m = grid.data.marks[s.id]?.[examSubject.id];
      next[s.id] = {
        marks:
          m?.marksObtained !== null && m?.marksObtained !== undefined
            ? String(Number(m.marksObtained))
            : "",
        isAbsent: m?.isAbsent ?? false,
        remarks: m?.remarks ?? "",
      };
    }
    setBuffer(next);
  }, [grid.data, examSubject]);

  function setBufferField(
    studentId: string,
    field: "marks" | "isAbsent" | "remarks",
    value: string | boolean,
  ) {
    setBuffer((cur) => ({
      ...cur,
      [studentId]: {
        ...(cur[studentId] ?? {
          marks: "",
          isAbsent: false,
          remarks: "",
        }),
        [field]: value,
      },
    }));
  }

  function isInvalid(value: string): boolean {
    if (value === "") return false;
    const n = Number(value);
    if (!Number.isFinite(n)) return true;
    return n < 0 || n > maxMarks;
  }

  const enteredCount = Object.values(buffer).filter(
    (b) => b.isAbsent || (b.marks !== "" && !isInvalid(b.marks)),
  ).length;
  const totalStudents = grid.data?.students.length ?? 0;

  async function onSave() {
    if (!examSubject) return;
    const marks = Object.entries(buffer)
      .map(([studentId, b]) => {
        if (b.isAbsent) {
          return {
            studentId,
            isAbsent: true,
            marksObtained: null,
            remarks: b.remarks || null,
          };
        }
        if (b.marks === "") {
          return null;
        }
        if (isInvalid(b.marks)) return null;
        return {
          studentId,
          isAbsent: false,
          marksObtained: Number(b.marks),
          remarks: b.remarks || null,
        };
      })
      .filter((m): m is NonNullable<typeof m> => m !== null);
    if (marks.length === 0) {
      toast.error("Nothing to save.");
      return;
    }
    try {
      const res = await bulkEnter.mutateAsync({
        examSubjectId: examSubject.id,
        marks,
      });
      toast.success(`Saved ${res.saved} marks.`);
      await utils.marks.getMarksGrid.invalidate({
        examId,
        classId,
        subjectId,
      });
      await utils.exam.list.invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save.");
    }
  }

  async function onMarkAllAbsent() {
    if (!grid.data) return;
    setBuffer((cur) => {
      const next = { ...cur };
      for (const s of grid.data!.students) {
        next[s.id] = { ...(next[s.id] ?? { marks: "", isAbsent: false, remarks: "" }), isAbsent: true, marks: "" };
      }
      return next;
    });
  }

  if (!canMark) {
    return (
      <p className="rounded-xl border border-dashed border-border-soft bg-card p-10 text-center text-sm text-muted-foreground">
        Marks entry is open only when the exam is in <strong>Marks entry</strong>{" "}
        status. Current: <strong>{statusLabel}</strong>.
      </p>
    );
  }

  if (examSubjects.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border-soft bg-card p-10 text-center text-sm text-muted-foreground">
        No subjects configured for this exam yet.
      </p>
    );
  }

  return (
    <div>
      <div className="grid gap-3 rounded-xl border border-border-soft bg-card p-4 shadow-[0_1px_0_rgba(20,26,16,0.03)] sm:grid-cols-3">
        <div>
          <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Class
          </label>
          <select
            value={classId}
            onChange={(e) => {
              setClassId(e.target.value);
              setSubjectId("");
            }}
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
            Subject
          </label>
          <select
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            className="mt-1 h-9 w-full rounded-lg border border-input bg-card px-3 text-sm"
            disabled={subjectsInClass.length === 0}
          >
            {subjectsInClass.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-end justify-end">
          <Button variant="ghost" onClick={onMarkAllAbsent}>
            Mark all absent
          </Button>
        </div>
      </div>

      <header className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm">
          <span className="font-semibold tabular-nums text-foreground">
            {enteredCount}/{totalStudents}
          </span>{" "}
          <span className="text-muted-foreground">entered ·</span>
          {examSubject && (
            <span className="ml-2 text-muted-foreground">
              max <strong className="text-foreground">{examSubject.maxMarks}</strong>{" "}
              · pass{" "}
              <strong className="text-foreground">
                {examSubject.passingMarks}
              </strong>
            </span>
          )}
        </p>
        <Button variant="action" onClick={onSave} disabled={bulkEnter.isPending}>
          {bulkEnter.isPending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Save className="size-4" />
          )}
          Save marks
        </Button>
      </header>

      <section className="mt-4 overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
        {grid.isLoading ? (
          <div className="p-5">
            <Skeleton className="h-32" />
          </div>
        ) : !grid.data || grid.data.students.length === 0 ? (
          <p className="p-10 text-center text-sm text-muted-foreground">
            No students enrolled in this class yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border-soft bg-background-subtle text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                <tr>
                  <th className="px-5 py-3 text-left font-semibold">Roll</th>
                  <th className="px-3 py-3 text-left font-semibold">Name</th>
                  <th className="px-3 py-3 text-right font-semibold">
                    Marks (out of {maxMarks})
                  </th>
                  <th className="px-3 py-3 text-center font-semibold">
                    Absent
                  </th>
                  <th className="px-3 py-3 text-left font-semibold">
                    Remarks
                  </th>
                  <th className="px-5 py-3 text-right font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {grid.data.students.map((s, idx) => {
                  const b = buffer[s.id] ?? {
                    marks: "",
                    isAbsent: false,
                    remarks: "",
                  };
                  const invalid = isInvalid(b.marks);
                  const entered = b.isAbsent || (b.marks !== "" && !invalid);
                  return (
                    <tr
                      key={s.id}
                      className="border-b border-border-soft last:border-b-0 transition hover:bg-primary-50/30"
                    >
                      <td className="px-5 py-2 align-middle tabular-nums text-muted-foreground">
                        {s.rollNumber ?? "—"}
                      </td>
                      <td className="px-3 py-2 align-middle font-medium text-foreground">
                        {s.firstName} {s.lastName}
                      </td>
                      <td className="px-3 py-2 align-middle text-right">
                        <input
                          type="number"
                          min={0}
                          max={maxMarks}
                          step="0.5"
                          value={b.marks}
                          onChange={(e) =>
                            setBufferField(s.id, "marks", e.target.value)
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              const next = e.currentTarget
                                .closest("tr")
                                ?.nextElementSibling?.querySelector(
                                  'input[type="number"]',
                                ) as HTMLInputElement | null;
                              next?.focus();
                              next?.select();
                            }
                          }}
                          disabled={b.isAbsent}
                          className={cn(
                            "h-8 w-24 rounded border bg-card px-2 text-right text-xs",
                            invalid
                              ? "border-danger"
                              : "border-input focus-visible:border-ring",
                            b.isAbsent && "opacity-50",
                          )}
                          data-row={idx}
                        />
                      </td>
                      <td className="px-3 py-2 text-center align-middle">
                        <input
                          type="checkbox"
                          checked={b.isAbsent}
                          onChange={(e) =>
                            setBufferField(
                              s.id,
                              "isAbsent",
                              e.target.checked,
                            )
                          }
                          className="size-4 accent-primary-600"
                        />
                      </td>
                      <td className="px-3 py-2 align-middle">
                        <input
                          type="text"
                          value={b.remarks}
                          onChange={(e) =>
                            setBufferField(
                              s.id,
                              "remarks",
                              e.target.value,
                            )
                          }
                          placeholder="—"
                          className="h-8 w-full rounded border border-input bg-card px-2 text-xs"
                        />
                      </td>
                      <td className="px-5 py-2 text-right align-middle">
                        {entered ? (
                          <span className="inline-flex items-center gap-1 text-[11px] text-success-fg">
                            <CheckCircle2 className="size-3" />
                            Ready
                          </span>
                        ) : invalid ? (
                          <span className="text-[11px] text-danger-fg">
                            Out of range
                          </span>
                        ) : (
                          <span className="text-[11px] text-muted-foreground">
                            —
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {classId && subjectId && grid.data && examSubject && (
        <TestRollupGrid
          examId={examId}
          classId={classId}
          subjectId={subjectId}
          subjectName={
            subjectsInClass.find((s) => s.id === subjectId)?.name ?? "—"
          }
          students={grid.data.students.map((s) => ({
            id: s.id,
            firstName: s.firstName,
            lastName: s.lastName,
            rollNumber: s.rollNumber,
          }))}
          canEdit={canMark}
        />
      )}
    </div>
  );
}
