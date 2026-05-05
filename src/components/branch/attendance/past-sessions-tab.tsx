// Past sessions browser. Date-range + class/section filters, then a
// flat list of sessions ordered by date desc. Click → opens the
// read-only marking view for that session.
"use client";
import * as React from "react";
import Link from "next/link";
import { format } from "date-fns";
import { Lock, ArrowRight } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";

function isoDays(daysFromNow: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  return d.toISOString().slice(0, 10);
}

export function PastSessionsTab({
  branchId,
  canMark,
}: {
  branchId: string;
  canMark: boolean;
}) {
  void canMark;
  const [fromDate, setFromDate] = React.useState(isoDays(-30));
  const [toDate, setToDate] = React.useState(isoDays(0));
  const [classId, setClassId] = React.useState<string>("");
  const [sectionId, setSectionId] = React.useState<string>("");

  const list = trpc.attendance.listSessions.useQuery({
    branchId,
    fromDate: new Date(fromDate),
    toDate: new Date(toDate),
    classId: classId || undefined,
    sectionId: sectionId || undefined,
  });

  // Pull class/section options from the same data set so filters never
  // include an irrelevant option.
  const classOptions = React.useMemo(() => {
    if (!list.data) return [];
    const map = new Map<string, string>();
    for (const r of list.data) {
      map.set(r.session.classId, r.className);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [list.data]);

  const sectionOptions = React.useMemo(() => {
    if (!list.data) return [];
    const map = new Map<string, string>();
    for (const r of list.data) {
      if (classId && r.session.classId !== classId) continue;
      map.set(r.session.sectionId, `${r.className} · ${r.sectionName}`);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [list.data, classId]);

  return (
    <div>
      <div className="grid gap-3 rounded-xl border border-border-soft bg-card p-4 shadow-[0_1px_0_rgba(20,26,16,0.03)] sm:grid-cols-4">
        <div>
          <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            From
          </label>
          <Input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="mt-1"
          />
        </div>
        <div>
          <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            To
          </label>
          <Input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="mt-1"
          />
        </div>
        <div>
          <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Class
          </label>
          <select
            value={classId}
            onChange={(e) => {
              setClassId(e.target.value);
              setSectionId("");
            }}
            className="mt-1 h-9 w-full rounded-lg border border-input bg-card px-3 text-sm"
          >
            <option value="">All</option>
            {classOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Section
          </label>
          <select
            value={sectionId}
            onChange={(e) => setSectionId(e.target.value)}
            className="mt-1 h-9 w-full rounded-lg border border-input bg-card px-3 text-sm"
          >
            <option value="">All</option>
            {sectionOptions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <section className="mt-5 overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
        {list.isLoading ? (
          <div className="p-5">
            <Skeleton className="h-32 rounded-lg" />
          </div>
        ) : !list.data || list.data.length === 0 ? (
          <p className="p-10 text-center text-sm text-muted-foreground">
            No sessions in this range.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border-soft bg-background-subtle text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                <tr>
                  <th className="px-5 py-3 text-left font-semibold">Date</th>
                  <th className="px-3 py-3 text-left font-semibold">
                    Class · Section
                  </th>
                  <th className="px-3 py-3 text-left font-semibold">
                    Marked by
                  </th>
                  <th className="px-3 py-3 text-right font-semibold">
                    Marked
                  </th>
                  <th className="px-3 py-3 text-left font-semibold">Status</th>
                  <th className="px-5 py-3 text-right font-semibold">Open</th>
                </tr>
              </thead>
              <tbody>
                {list.data.map((row) => {
                  const isLocked = row.session.lockStatus === "locked";
                  return (
                    <tr
                      key={row.session.id}
                      className="border-b border-border-soft last:border-b-0 transition hover:bg-primary-50/30"
                    >
                      <td className="px-5 py-3 align-middle text-foreground">
                        {format(new Date(row.session.date), "MMM d, yyyy")}
                      </td>
                      <td className="px-3 py-3 align-middle text-foreground">
                        {row.className} · {row.sectionName}
                      </td>
                      <td className="px-3 py-3 align-middle text-muted-foreground">
                        {row.markedByName ?? "—"}
                      </td>
                      <td className="px-3 py-3 text-right align-middle tabular-nums text-foreground">
                        {row.marked}/{row.total}
                      </td>
                      <td className="px-3 py-3 align-middle">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ring-1 ring-inset",
                            isLocked
                              ? "bg-warning-bg text-warning-fg ring-warning/20"
                              : "bg-info-bg text-info-fg ring-info/20",
                          )}
                        >
                          {isLocked ? (
                            <>
                              <Lock className="size-2.5" /> Locked
                            </>
                          ) : (
                            "Open"
                          )}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-right align-middle">
                        <Link
                          href={`/b/${branchId}/attendance/mark/${row.session.id}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-primary-50 px-2.5 py-1 text-xs font-medium text-primary-700 transition hover:bg-primary-100"
                        >
                          Open <ArrowRight className="size-3" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
