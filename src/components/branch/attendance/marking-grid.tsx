// Marking grid. One row per student in the session. Status chips flip
// optimistically and call markStudent in the background; we don't
// debounce per-row because a teacher tapping fast across students
// expects each tap to land — debouncing would coalesce different
// students' chips. We invalidate the session query on every successful
// mark so the marked-count up top stays accurate without a refetch
// loop.
"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  ArrowLeft,
  Lock,
  LockOpen,
  CheckCircle2,
  XCircle,
  Clock4,
  Sun,
  ShieldCheck,
  Loader2,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";

type Status = "present" | "absent" | "late" | "half_day" | "excused";

const STATUS_OPTIONS: {
  value: Status;
  label: string;
  short: string;
  icon: React.ComponentType<{ className?: string }>;
  classes: string;
  activeClasses: string;
}[] = [
  {
    value: "present",
    label: "Present",
    short: "P",
    icon: CheckCircle2,
    classes: "text-success-fg hover:bg-success-bg",
    activeClasses: "bg-success-bg text-success-fg ring-2 ring-success",
  },
  {
    value: "absent",
    label: "Absent",
    short: "A",
    icon: XCircle,
    classes: "text-danger-fg hover:bg-danger-bg",
    activeClasses: "bg-danger-bg text-danger-fg ring-2 ring-danger",
  },
  {
    value: "late",
    label: "Late",
    short: "L",
    icon: Clock4,
    classes: "text-warning-fg hover:bg-warning-bg",
    activeClasses: "bg-warning-bg text-warning-fg ring-2 ring-warning",
  },
  {
    value: "half_day",
    label: "Half day",
    short: "H",
    icon: Sun,
    classes: "text-tertiary-foreground hover:bg-background-subtle",
    activeClasses:
      "bg-background-subtle text-foreground ring-2 ring-border",
  },
  {
    value: "excused",
    label: "Excused",
    short: "E",
    icon: ShieldCheck,
    classes: "text-info-fg hover:bg-info-bg",
    activeClasses: "bg-info-bg text-info-fg ring-2 ring-info",
  },
];

type Filter = "all" | "marked" | "not_marked";

function initialsOf(first: string, last: string): string {
  return `${first[0] ?? ""}${last[0] ?? ""}`.toUpperCase() || "?";
}

export function MarkingGrid({
  branchId,
  sessionId,
  canMark,
  canUnlock,
}: {
  branchId: string;
  sessionId: string;
  canMark: boolean;
  canUnlock: boolean;
}) {
  const router = useRouter();
  const utils = trpc.useUtils();
  const session = trpc.attendance.getSession.useQuery({ sessionId });
  const markStudent = trpc.attendance.markStudent.useMutation();
  const bulkMark = trpc.attendance.bulkMark.useMutation();
  const lockSession = trpc.attendance.lockSession.useMutation();
  const unlockSession = trpc.attendance.unlockSession.useMutation();

  const [filter, setFilter] = React.useState<Filter>("all");
  // Local optimistic overlay so chip clicks register instantly even
  // before the mutation lands.
  const [overrides, setOverrides] = React.useState<
    Record<
      string,
      { status: Status; arrivalTime?: string | null; notes?: string | null }
    >
  >({});

  const isLocked = session.data?.session.lockStatus === "locked";

  function statusFor(studentId: string): string {
    return (
      overrides[studentId]?.status ??
      session.data?.records.find((r) => r.student.id === studentId)?.record
        .status ??
      "not_marked"
    );
  }

  async function flipStatus(studentId: string, next: Status) {
    if (!canMark || isLocked) return;
    setOverrides((s) => ({ ...s, [studentId]: { status: next } }));
    try {
      await markStudent.mutateAsync({
        sessionId,
        studentId,
        status: next,
      });
      await utils.attendance.getSession.invalidate({ sessionId });
    } catch (e) {
      // Roll the optimistic flip back on error.
      setOverrides((s) => {
        const next = { ...s };
        delete next[studentId];
        return next;
      });
      toast.error(e instanceof Error ? e.message : "Could not mark.");
    }
  }

  async function setArrivalTime(studentId: string, t: string) {
    if (!canMark || isLocked) return;
    try {
      await markStudent.mutateAsync({
        sessionId,
        studentId,
        status: "late",
        arrivalTime: t,
      });
      await utils.attendance.getSession.invalidate({ sessionId });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save time.");
    }
  }

  async function setNotes(studentId: string, notes: string) {
    if (!canMark || isLocked) return;
    const cur = statusFor(studentId);
    if (cur === "not_marked") return;
    try {
      await markStudent.mutateAsync({
        sessionId,
        studentId,
        status: cur as Status,
        notes,
      });
      await utils.attendance.getSession.invalidate({ sessionId });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save note.");
    }
  }

  async function markAllPresent() {
    if (!canMark || isLocked) return;
    try {
      const res = await bulkMark.mutateAsync({
        sessionId,
        status: "present",
      });
      toast.success(`Marked ${res.updated} students present.`);
      setOverrides({});
      await utils.attendance.getSession.invalidate({ sessionId });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not bulk-mark.");
    }
  }

  async function markRemainingPresent() {
    if (!canMark || isLocked || !session.data) return;
    const alreadyMarked = session.data.records
      .filter((r) => statusFor(r.student.id) !== "not_marked")
      .map((r) => r.student.id);
    try {
      const res = await bulkMark.mutateAsync({
        sessionId,
        status: "present",
        excludeStudentIds: alreadyMarked,
      });
      toast.success(`Marked ${res.updated} remaining students present.`);
      setOverrides({});
      await utils.attendance.getSession.invalidate({ sessionId });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not bulk-mark.");
    }
  }

  async function onLock() {
    if (!canMark) return;
    try {
      await lockSession.mutateAsync({ sessionId });
      toast.success("Session locked.");
      await utils.attendance.getSession.invalidate({ sessionId });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not lock.");
    }
  }

  async function onUnlock() {
    if (!canUnlock) return;
    try {
      await unlockSession.mutateAsync({ sessionId });
      toast.success("Session unlocked.");
      await utils.attendance.getSession.invalidate({ sessionId });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not unlock.");
    }
  }

  if (session.isLoading) {
    return (
      <div className="grid gap-3">
        <Skeleton className="h-16 rounded-xl" />
        <Skeleton className="h-96 rounded-xl" />
      </div>
    );
  }
  if (!session.data) {
    return (
      <p className="rounded-xl border border-border-soft bg-card p-10 text-center text-sm text-muted-foreground">
        Session not found.
      </p>
    );
  }

  const records = session.data.records;
  const total = records.length;
  const marked = records.filter(
    (r) => statusFor(r.student.id) !== "not_marked",
  ).length;
  const pct = total === 0 ? 0 : Math.round((marked / total) * 100);

  const filtered = records.filter((r) => {
    const s = statusFor(r.student.id);
    if (filter === "marked") return s !== "not_marked";
    if (filter === "not_marked") return s === "not_marked";
    return true;
  });

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <button
          onClick={() => router.push(`/b/${branchId}/attendance`)}
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> Back
        </button>
      </div>

      <header className="mt-3 flex flex-wrap items-end justify-between gap-3 rounded-xl border border-border-soft bg-card p-4 shadow-[0_1px_0_rgba(20,26,16,0.03)]">
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            {session.data.class?.name} · {session.data.section?.name}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {format(new Date(session.data.session.date), "EEEE, MMM d, yyyy")}
            {session.data.markedBy && (
              <>
                {" · "}
                <span className="text-xs">
                  Started by {session.data.markedBy.name ?? session.data.markedBy.email}
                </span>
              </>
            )}
          </p>
          <p className="mt-1 text-xs">
            <span className="font-semibold text-foreground tabular-nums">
              {marked}/{total}
            </span>{" "}
            <span className="text-muted-foreground">marked · {pct}%</span>
            {isLocked && (
              <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-warning-bg px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-warning-fg ring-1 ring-warning/20">
                <Lock className="size-3" /> Locked
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isLocked && canMark && (
            <Button variant="ghost" onClick={markAllPresent}>
              {bulkMark.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <CheckCircle2 className="size-4" />
              )}
              Mark all present
            </Button>
          )}
          {!isLocked && canMark && (
            <Button variant="action" onClick={onLock}>
              <Lock className="size-4" /> Lock session
            </Button>
          )}
          {isLocked && canUnlock && (
            <Button variant="ghost" onClick={onUnlock}>
              <LockOpen className="size-4" /> Unlock
            </Button>
          )}
        </div>
      </header>

      <div className="mt-4 flex items-center gap-2 text-xs">
        <span className="font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          Filter
        </span>
        {(["all", "not_marked", "marked"] as Filter[]).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium transition",
              filter === f
                ? "border-primary-600 bg-primary-100 text-primary-700"
                : "border-border-soft bg-card text-muted-foreground hover:border-primary-300",
            )}
          >
            {f === "all" ? "All" : f === "marked" ? "Marked" : "Not marked"}
          </button>
        ))}
      </div>

      <section className="mt-4 overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
        {records.length === 0 ? (
          <p className="p-10 text-center text-sm text-muted-foreground">
            No students enrolled in this section yet.
          </p>
        ) : filtered.length === 0 ? (
          <p className="p-10 text-center text-sm text-muted-foreground">
            No students match this filter.
          </p>
        ) : (
          <ul className="divide-y divide-border-soft">
            {filtered.map((row) => {
              const status = statusFor(row.student.id) as Status | "not_marked";
              return (
                <StudentRow
                  key={row.record.id}
                  row={row}
                  status={status}
                  isLocked={isLocked}
                  canMark={canMark}
                  onFlip={flipStatus}
                  onArrivalTime={setArrivalTime}
                  onNotes={setNotes}
                />
              );
            })}
          </ul>
        )}
      </section>

      {!isLocked && canMark && marked < total && (
        <div className="sticky bottom-3 mt-4 flex justify-end">
          <Button variant="action" onClick={markRemainingPresent}>
            <CheckCircle2 className="size-4" />
            Mark {total - marked} remaining as present
          </Button>
        </div>
      )}
    </div>
  );
}

type RowData = {
  record: {
    id: string;
    status: string;
    arrivalTime: string | null;
    notes: string | null;
  };
  student: {
    id: string;
    firstName: string;
    lastName: string;
    rollNumber: number | null;
    photoUrl: string | null;
    grNumber: string;
  };
};

function StudentRow({
  row,
  status,
  isLocked,
  canMark,
  onFlip,
  onArrivalTime,
  onNotes,
}: {
  row: RowData;
  status: Status | "not_marked";
  isLocked: boolean;
  canMark: boolean;
  onFlip: (studentId: string, next: Status) => void;
  onArrivalTime: (studentId: string, t: string) => void;
  onNotes: (studentId: string, notes: string) => void;
}) {
  const [arrival, setArrival] = React.useState<string>(
    row.record.arrivalTime ?? "",
  );
  const [notes, setNotes] = React.useState<string>(row.record.notes ?? "");

  React.useEffect(() => {
    setArrival(row.record.arrivalTime ?? "");
    setNotes(row.record.notes ?? "");
  }, [row.record.arrivalTime, row.record.notes]);

  const initials = initialsOf(row.student.firstName, row.student.lastName);
  return (
    <li className="grid gap-3 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:px-5">
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid size-8 place-items-center rounded-full bg-primary-100 text-[11px] font-semibold text-primary-700">
          {initials}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-foreground">
            {row.student.rollNumber !== null && (
              <span className="mr-1.5 inline-flex h-5 w-7 items-center justify-center rounded bg-background-subtle text-[10px] font-semibold tabular-nums text-muted-foreground">
                #{row.student.rollNumber}
              </span>
            )}
            {row.student.firstName} {row.student.lastName}
          </p>
          <p className="text-[11px] text-muted-foreground">
            GR {row.student.grNumber}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 sm:flex-nowrap">
        {STATUS_OPTIONS.map((opt) => {
          const isActive = status === opt.value;
          return (
            <motion.button
              key={opt.value}
              type="button"
              disabled={isLocked || !canMark}
              onClick={() => onFlip(row.student.id, opt.value)}
              whileTap={{ scale: 0.92 }}
              className={cn(
                "inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-50",
                isActive ? opt.activeClasses : opt.classes,
              )}
              aria-pressed={isActive}
            >
              <opt.icon className="size-3.5" />
              <span className="hidden sm:inline">{opt.label}</span>
              <span className="sm:hidden">{opt.short}</span>
            </motion.button>
          );
        })}
      </div>

      {(status === "late" || status === "half_day" || status === "excused") && (
        <div className="grid gap-2 sm:col-span-2 sm:grid-cols-[160px_minmax(0,1fr)]">
          {status === "late" && (
            <Input
              type="time"
              value={arrival}
              onChange={(e) => setArrival(e.target.value)}
              onBlur={() =>
                arrival && arrival !== row.record.arrivalTime
                  ? onArrivalTime(row.student.id, arrival)
                  : undefined
              }
              disabled={isLocked || !canMark}
              className="h-8 text-xs"
              aria-label="Arrival time"
            />
          )}
          <Input
            type="text"
            value={notes}
            placeholder="Notes (e.g., doctor's note)"
            onChange={(e) => setNotes(e.target.value)}
            onBlur={() =>
              notes !== (row.record.notes ?? "")
                ? onNotes(row.student.id, notes)
                : undefined
            }
            disabled={isLocked || !canMark}
            className="h-8 text-xs"
            aria-label="Notes"
          />
        </div>
      )}
    </li>
  );
}
