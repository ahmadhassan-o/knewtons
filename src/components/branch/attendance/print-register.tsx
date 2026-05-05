// Traditional Pakistani attendance register: row per student, column
// per day, P/A/L/E/H in the cell. CSS uses @page landscape + @media
// print to hide the chrome strip when the user prints.
"use client";
import * as React from "react";
import { format } from "date-fns";
import { Printer, ArrowLeft } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";

const STATUS_TO_MARK: Record<string, string> = {
  present: "P",
  absent: "A",
  late: "L",
  half_day: "H",
  excused: "E",
  not_marked: "—",
};

const MARK_TINTS: Record<string, string> = {
  P: "text-success-fg",
  A: "text-danger-fg",
  L: "text-warning-fg",
  H: "text-foreground",
  E: "text-info-fg",
  "—": "text-tertiary-foreground",
};

export function PrintRegister({
  branchId,
  sectionId,
  fromDate,
  toDate,
}: {
  branchId: string;
  sectionId: string;
  fromDate: string;
  toDate: string;
}) {
  const enabled = !!sectionId && !!fromDate && !!toDate;
  const data = trpc.attendance.registerData.useQuery(
    {
      sectionId,
      fromDate: new Date(fromDate),
      toDate: new Date(toDate),
    },
    { enabled },
  );

  function onPrint() {
    if (typeof window !== "undefined") window.print();
  }

  if (!enabled) {
    return (
      <div className="rounded-xl border border-dashed border-border-soft bg-card p-10 text-center">
        <h1 className="text-base font-semibold text-foreground">
          Missing parameters
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          The print register needs a section + date range. Open it from the
          Reports tab.
        </p>
        <a
          href={`/b/${branchId}/attendance?tab=reports`}
          className="mt-3 inline-block text-sm font-medium text-primary-700 hover:underline"
        >
          ← Back to reports
        </a>
      </div>
    );
  }

  return (
    <div>
      <style>{printStyles}</style>

      <header className="print-hide flex items-center justify-between gap-3">
        <a
          href={`/b/${branchId}/attendance?tab=reports`}
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> Back to reports
        </a>
        <button
          onClick={onPrint}
          className="inline-flex items-center gap-1 rounded-lg bg-primary-700 px-3 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary-800"
        >
          <Printer className="size-4" /> Print
        </button>
      </header>

      {data.isLoading ? (
        <p className="mt-5 text-sm text-muted-foreground">Loading register…</p>
      ) : !data.data ? (
        <p className="mt-5 text-sm text-muted-foreground">
          Could not load register.
        </p>
      ) : (
        <article className="register mt-5 rounded-xl border border-border-soft bg-card p-6 print:rounded-none print:border-0 print:p-0 print:shadow-none">
          <div className="flex items-baseline justify-between border-b border-border-soft pb-3">
            <h1 className="text-lg font-bold text-foreground">
              Attendance Register
            </h1>
            <span className="text-xs text-muted-foreground">
              {format(new Date(fromDate), "MMM d, yyyy")} —{" "}
              {format(new Date(toDate), "MMM d, yyyy")}
            </span>
          </div>
          <div className="mt-2 grid gap-1 text-sm text-foreground sm:grid-cols-3">
            <p>
              <span className="text-muted-foreground">Branch:</span>{" "}
              {data.data.branchName}
            </p>
            <p>
              <span className="text-muted-foreground">Class:</span>{" "}
              {data.data.className}
            </p>
            <p>
              <span className="text-muted-foreground">Section:</span>{" "}
              {data.data.sectionName}
            </p>
          </div>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr>
                  <th className="border border-border-soft bg-background-subtle px-2 py-1 text-left font-semibold">
                    Roll
                  </th>
                  <th className="border border-border-soft bg-background-subtle px-2 py-1 text-left font-semibold">
                    Name
                  </th>
                  {data.data.dates.map((d) => (
                    <th
                      key={d}
                      className="border border-border-soft bg-background-subtle px-1 py-1 text-center font-semibold"
                      title={format(new Date(d), "EEE, MMM d")}
                    >
                      {format(new Date(d), "d")}
                      <div className="text-[8px] font-normal text-muted-foreground">
                        {format(new Date(d), "EEE")}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.data.students.map((s) => (
                  <tr key={s.id}>
                    <td className="border border-border-soft px-2 py-1 tabular-nums text-muted-foreground">
                      {s.rollNumber ?? ""}
                    </td>
                    <td className="border border-border-soft px-2 py-1 font-medium text-foreground">
                      {s.firstName} {s.lastName}
                    </td>
                    {data.data!.dates.map((d) => {
                      const status = s.marks[d] ?? "not_marked";
                      const mark = STATUS_TO_MARK[status] ?? "—";
                      return (
                        <td
                          key={d}
                          className={cn(
                            "border border-border-soft px-1 py-1 text-center font-mono text-[11px] font-semibold",
                            MARK_TINTS[mark],
                          )}
                        >
                          {mark}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-3 flex flex-wrap gap-3 text-[10px] text-muted-foreground">
            <span>P = Present</span>
            <span>A = Absent</span>
            <span>L = Late</span>
            <span>H = Half day</span>
            <span>E = Excused</span>
          </div>
        </article>
      )}
    </div>
  );
}

const printStyles = `
@page {
  size: A4 landscape;
  margin: 12mm;
}
@media print {
  .print-hide { display: none !important; }
  body { background: white !important; }
  .register table th, .register table td {
    border-color: #777 !important;
  }
}
`;
