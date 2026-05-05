// Read-only summary of the exam's per-class subject configuration.
// Edit support lands in a follow-up; the wizard already covers create.
"use client";
import * as React from "react";
import { format } from "date-fns";

type Row = {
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

export function ExamSetupView({ examSubjects }: { examSubjects: Row[] }) {
  const byClass = React.useMemo(() => {
    const map = new Map<string, { className: string; rows: Row[] }>();
    for (const r of examSubjects) {
      const cur = map.get(r.class.id) ?? {
        className: r.class.name,
        rows: [],
      };
      cur.rows.push(r);
      map.set(r.class.id, cur);
    }
    return Array.from(map.entries());
  }, [examSubjects]);

  if (examSubjects.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border-soft bg-card p-10 text-center text-sm text-muted-foreground">
        No subjects configured for this exam yet.
      </p>
    );
  }

  return (
    <div className="grid gap-4">
      {byClass.map(([classId, group]) => (
        <section
          key={classId}
          className="overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]"
        >
          <header className="border-b border-border-soft bg-background-subtle px-5 py-3">
            <h3 className="text-sm font-semibold text-foreground">
              {group.className}
              <span className="ml-2 text-xs font-normal text-muted-foreground">
                {group.rows.length} subject{group.rows.length === 1 ? "" : "s"}
              </span>
            </h3>
          </header>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border-soft bg-background-subtle text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                <tr>
                  <th className="px-5 py-3 text-left font-semibold">Subject</th>
                  <th className="px-3 py-3 text-right font-semibold">Max</th>
                  <th className="px-3 py-3 text-right font-semibold">
                    Passing
                  </th>
                  <th className="px-3 py-3 text-right font-semibold">
                    Weight
                  </th>
                  <th className="px-5 py-3 text-left font-semibold">
                    Exam date
                  </th>
                </tr>
              </thead>
              <tbody>
                {group.rows.map((r) => (
                  <tr
                    key={r.examSubject.id}
                    className="border-b border-border-soft last:border-b-0"
                  >
                    <td className="px-5 py-2 align-middle text-foreground">
                      {r.subject.name}{" "}
                      <span className="ml-1 font-mono text-[10px] text-tertiary-foreground">
                        {r.subject.code}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {r.examSubject.maxMarks}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {r.examSubject.passingMarks}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {Number(r.examSubject.weightInTotal)}%
                    </td>
                    <td className="px-5 py-2 text-muted-foreground">
                      {r.examSubject.examDate
                        ? format(
                            new Date(r.examSubject.examDate),
                            "MMM d, yyyy",
                          )
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}
