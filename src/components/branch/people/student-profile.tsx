// Student profile shell: header (avatar, name, status, actions) +
// query-param tabs (Overview, Family, Academic, Documents, History).
// All data flows through tRPC student.getById; siblings come from a
// derived list helper inside the same procedure's response.
"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { format, differenceInYears } from "date-fns";
import {
  Pencil,
  ArrowLeftRight,
  UserMinus,
  RotateCw,
  Loader2,
  Phone,
  Mail,
  IdCard,
  Briefcase,
  ShieldCheck,
  ShieldOff,
  HeartPulse,
  Trash2,
  ArrowLeft,
  ChevronRight,
} from "lucide-react";
import { toast } from "sonner";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@/server/routers/_app";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";

type StudentDetail = inferRouterOutputs<AppRouter>["student"]["getById"];
type StudentRow = StudentDetail["student"];
type GuardianRow = StudentDetail["guardians"][number];
type HistoryRow = StudentDetail["history"][number];
type DocumentRow = StudentDetail["documents"][number];
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { StudentEditDialog } from "./student-edit-dialog";
import { StudentTransferDialog } from "./student-transfer-dialog";
import { StudentWithdrawDialog } from "./student-withdraw-dialog";

type TabId = "overview" | "family" | "academic" | "documents" | "history";

const TABS: { id: TabId; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "family", label: "Family" },
  { id: "academic", label: "Academic" },
  { id: "documents", label: "Documents" },
  { id: "history", label: "History" },
];

const STATUS_PILL: Record<
  string,
  { label: string; className: string }
> = {
  enrolled: {
    label: "Enrolled",
    className: "bg-success-bg text-success-fg ring-success/20",
  },
  withdrawn: {
    label: "Withdrawn",
    className: "bg-background-subtle text-muted-foreground ring-border-soft",
  },
  transferred_out: {
    label: "Transferred",
    className: "bg-info-bg text-info-fg ring-info/20",
  },
  inactive: {
    label: "Inactive",
    className: "bg-warning-bg text-warning-fg ring-warning/20",
  },
  passed_out: {
    label: "Passed out",
    className: "bg-accent/15 text-primary-700 ring-accent/30",
  },
};

const RELATIONSHIP_LABELS: Record<string, string> = {
  father: "Father",
  mother: "Mother",
  brother: "Brother",
  sister: "Sister",
  uncle: "Uncle",
  aunt: "Aunt",
  grandfather: "Grandfather",
  grandmother: "Grandmother",
  guardian: "Guardian",
  other: "Other",
};

function initialsOf(first: string, last: string): string {
  const f = first.trim()[0]?.toUpperCase() ?? "";
  const l = last.trim()[0]?.toUpperCase() ?? "";
  return `${f}${l}` || "?";
}

function tryFormat(d: Date | string | null | undefined, fmt: string): string {
  if (!d) return "—";
  try {
    const dt = typeof d === "string" ? new Date(d) : d;
    if (Number.isNaN(dt.getTime())) return "—";
    return format(dt, fmt);
  } catch {
    return "—";
  }
}

export function StudentProfile({
  branchId,
  studentId,
  canManage,
}: {
  branchId: string;
  studentId: string;
  canManage: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const params = useSearchParams();
  const utils = trpc.useUtils();

  const tab = ((params.get("tab") ?? "overview") as TabId);
  const wantsEdit = params.get("edit") === "1";

  const studentQuery = trpc.student.getById.useQuery({ id: studentId });
  const reactivate = trpc.student.reactivate.useMutation();
  const softDelete = trpc.student.softDelete.useMutation();

  const [editOpen, setEditOpen] = React.useState(false);
  const [transferOpen, setTransferOpen] = React.useState(false);
  const [withdrawOpen, setWithdrawOpen] = React.useState(false);
  const [confirmReactivate, setConfirmReactivate] = React.useState(false);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [deleteReason, setDeleteReason] = React.useState("");

  // ?edit=1 entry path from the list row menu — open the dialog and
  // strip the query param so a refresh doesn't re-open it.
  React.useEffect(() => {
    if (wantsEdit && studentQuery.data && canManage) {
      setEditOpen(true);
      const next = new URLSearchParams(params.toString());
      next.delete("edit");
      router.replace(
        next.toString() ? `${pathname}?${next.toString()}` : pathname,
        { scroll: false },
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantsEdit, studentQuery.data, canManage]);

  if (studentQuery.isLoading) {
    return (
      <div className="grid gap-4">
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-10 rounded-lg" />
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    );
  }

  if (!studentQuery.data) {
    return (
      <div className="rounded-2xl border border-dashed border-border-soft bg-card px-6 py-14 text-center">
        <h2 className="text-base font-semibold text-foreground">
          Student not found
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          They may have been transferred to another branch or removed.
        </p>
        <Button asChild variant="ghost" className="mt-3">
          <Link href={`/b/${branchId}/students`}>
            <ArrowLeft className="size-4" /> Back to students
          </Link>
        </Button>
      </div>
    );
  }

  const data = studentQuery.data;
  const s = data.student;
  const branch = data.branch;
  const status = s.admissionStatus;
  const statusMeta = STATUS_PILL[status] ?? STATUS_PILL.enrolled;

  const dob = s.dateOfBirth ? new Date(s.dateOfBirth as unknown as string) : null;
  const age = dob ? differenceInYears(new Date(), dob) : null;

  function setTab(next: TabId) {
    const url = new URLSearchParams(params.toString());
    if (next === "overview") url.delete("tab");
    else url.set("tab", next);
    router.replace(
      url.toString() ? `${pathname}?${url.toString()}` : pathname,
      { scroll: false },
    );
  }

  async function handleReactivate() {
    try {
      await reactivate.mutateAsync({ id: studentId });
      toast.success("Student reactivated.");
      setConfirmReactivate(false);
      await utils.student.getById.invalidate({ id: studentId });
      await utils.student.list.invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not reactivate");
    }
  }

  async function handleSoftDelete() {
    try {
      await softDelete.mutateAsync({
        studentId,
        reason: deleteReason.trim() || undefined,
      });
      toast.success("Student moved to archive.");
      setConfirmDelete(false);
      setDeleteReason("");
      await utils.student.list.invalidate();
      router.push(`/b/${branchId}/students`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not delete student");
    }
  }

  return (
    <div>
      {/* Back link */}
      <div className="mb-3">
        <Link
          href={`/b/${branchId}/students`}
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-primary-700"
        >
          <ArrowLeft className="size-3.5" />
          Students
          <ChevronRight className="size-3 opacity-60" />
          <span className="truncate">{s.firstName} {s.lastName}</span>
        </Link>
      </div>

      {/* Header */}
      <header className="grid gap-4 rounded-2xl border border-border-soft bg-card p-5 shadow-[0_1px_0_rgba(20,26,16,0.03)] sm:grid-cols-[auto_1fr_auto] sm:items-start">
        <div className="grid size-[200px] max-w-full place-items-center overflow-hidden rounded-2xl bg-primary-100 text-4xl font-semibold text-primary-700 ring-1 ring-border-soft sm:size-[200px]">
          {s.photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={s.photoUrl}
              alt=""
              className="size-full object-cover"
            />
          ) : (
            initialsOf(s.firstName, s.lastName)
          )}
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              {s.firstName} {s.lastName}
            </h1>
            <span className="rounded bg-background-subtle px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
              {s.grNumber}
            </span>
            <span
              className={cn(
                "inline-flex h-5 items-center rounded-full px-2 text-[11px] font-medium ring-1 ring-inset",
                statusMeta.className,
              )}
            >
              {statusMeta.label}
            </span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {data.history[0]
              ? `${data.history[0].class.name} · ${data.history[0].section.name}${
                  s.rollNumber != null ? ` · Roll #${s.rollNumber}` : ""
                }`
              : "No class assigned"}
          </p>
          <p className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            <span>Admitted: {tryFormat(s.admissionDate as unknown as string, "PP")}</span>
            <span aria-hidden>·</span>
            <span>Branch: {branch.name}</span>
          </p>
        </div>
        {canManage && (
          <div className="flex flex-wrap items-center gap-1.5 sm:flex-col sm:items-end">
            <Button variant="ghost" size="sm" onClick={() => setEditOpen(true)}>
              <Pencil className="size-4" /> Edit
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setTransferOpen(true)}
            >
              <ArrowLeftRight className="size-4" /> Transfer
            </Button>
            {status === "withdrawn" ? (
              <Button
                variant="action"
                size="sm"
                onClick={() => setConfirmReactivate(true)}
              >
                <RotateCw className="size-4" /> Reactivate
              </Button>
            ) : (
              <Button
                variant="destructive"
                size="sm"
                onClick={() => setWithdrawOpen(true)}
              >
                <UserMinus className="size-4" /> Withdraw
              </Button>
            )}
          </div>
        )}
      </header>

      {/* Tab nav */}
      <nav
        role="tablist"
        aria-label="Profile sections"
        className="-mx-1 mt-5 flex items-end gap-1 overflow-x-auto border-b border-border-soft px-1"
      >
        {TABS.map((t) => {
          const active = t.id === tab;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.id)}
              className={cn(
                "relative whitespace-nowrap rounded-md px-3 py-2.5 text-sm transition-colors",
                active
                  ? "font-medium text-primary-700"
                  : "font-medium text-foreground/70 hover:bg-primary-50 hover:text-primary-700",
              )}
            >
              <span className="relative z-10">{t.label}</span>
              {active && (
                <motion.span
                  layoutId="active-student-tab"
                  aria-hidden
                  className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-primary-700"
                  transition={{ type: "spring", stiffness: 380, damping: 32 }}
                />
              )}
            </button>
          );
        })}
      </nav>

      <section className="mt-5">
        {tab === "overview" && (
          <OverviewTab
            student={s}
            ageYears={age}
            dob={dob}
          />
        )}
        {tab === "family" && (
          <FamilyTab
            studentId={studentId}
            guardians={data.guardians}
            canManage={canManage}
          />
        )}
        {tab === "academic" && <AcademicTab student={s} history={data.history} />}
        {tab === "documents" && (
          <DocumentsTab
            studentId={studentId}
            documents={data.documents}
            canManage={canManage}
            onChanged={() =>
              utils.student.getById.invalidate({ id: studentId })
            }
          />
        )}
        {tab === "history" && (
          <HistoryTab student={s} history={data.history} branchName={branch.name} />
        )}
      </section>

      {/* Phase J — danger zone. Soft-delete archives the student;
           their attendance/marks/fees stay intact. Restored via
           /b/<id>/students/archive. */}
      {canManage && (
        <section className="mt-6 rounded-2xl border border-danger/30 bg-danger-bg/20 p-5">
          <header className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-danger-fg">
                Danger zone
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Archive this student. Their history (attendance, marks, fees)
                is preserved and they won&apos;t appear in active rosters,
                vouchers, or auto messages. You can restore them from the
                archive at any time.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="shrink-0 border-danger/40 text-danger-fg hover:bg-danger-bg"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 className="size-4" /> Delete student
            </Button>
          </header>
        </section>
      )}

      {/* Dialogs */}
      {canManage && (
        <>
          <StudentEditDialog
            open={editOpen}
            onOpenChange={setEditOpen}
            studentId={studentId}
            initial={{
              firstName: s.firstName,
              lastName: s.lastName,
              dateOfBirth:
                typeof s.dateOfBirth === "string"
                  ? s.dateOfBirth.slice(0, 10)
                  : tryFormat(s.dateOfBirth, "yyyy-MM-dd"),
              gender: s.gender,
              bForm: s.bForm,
              religion: s.religion,
              bloodGroup: s.bloodGroup,
              nationality: s.nationality,
              address: s.address,
              previousSchool: s.previousSchool,
              medicalNotes: s.medicalNotes,
              emergencyContact: s.emergencyContact,
              photoUrl: s.photoUrl,
            }}
            onSaved={() => utils.student.getById.invalidate({ id: studentId })}
          />
          <StudentTransferDialog
            open={transferOpen}
            onOpenChange={setTransferOpen}
            studentId={studentId}
            studentName={`${s.firstName} ${s.lastName}`}
            currentBranchId={branchId}
          />
          <StudentWithdrawDialog
            open={withdrawOpen}
            onOpenChange={setWithdrawOpen}
            studentId={studentId}
            studentName={`${s.firstName} ${s.lastName}`}
            onSaved={() => utils.student.getById.invalidate({ id: studentId })}
          />
          <AlertDialog
            open={confirmDelete}
            onOpenChange={(next) => {
              if (!next) {
                setConfirmDelete(false);
                setDeleteReason("");
              }
            }}
          >
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  Delete {s.firstName} {s.lastName}?
                </AlertDialogTitle>
                <AlertDialogDescription>
                  Their history (attendance, marks, fees) will be preserved.
                  You can restore them from{" "}
                  <Link
                    href={`/b/${branchId}/students/archive`}
                    className="underline hover:text-primary-700"
                  >
                    the archive
                  </Link>
                  .
                </AlertDialogDescription>
              </AlertDialogHeader>
              <textarea
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                rows={2}
                placeholder="Optional reason (e.g. transferred to another school)"
                className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
              />
              <AlertDialogFooter>
                <AlertDialogCancel disabled={softDelete.isPending}>
                  Cancel
                </AlertDialogCancel>
                <AlertDialogAction
                  className="bg-danger text-white hover:bg-danger-fg"
                  onClick={handleSoftDelete}
                  disabled={softDelete.isPending}
                >
                  {softDelete.isPending && (
                    <Loader2 className="size-4 animate-spin" />
                  )}
                  Delete student
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <AlertDialog
            open={confirmReactivate}
            onOpenChange={setConfirmReactivate}
          >
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  Reactivate {s.firstName} {s.lastName}?
                </AlertDialogTitle>
                <AlertDialogDescription>
                  Sets the student&apos;s status back to enrolled. The previous
                  withdrawal date and reason are cleared.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={reactivate.isPending}>
                  Cancel
                </AlertDialogCancel>
                <AlertDialogAction
                  onClick={handleReactivate}
                  disabled={reactivate.isPending}
                >
                  {reactivate.isPending && (
                    <Loader2 className="size-4 animate-spin" />
                  )}
                  Reactivate
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Overview                                                                   */
/* -------------------------------------------------------------------------- */

function OverviewTab({
  student,
  ageYears,
  dob,
}: {
  student: StudentRow;
  ageYears: number | null;
  dob: Date | null;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <InfoCard title="Personal information">
        <Row label="Date of birth" value={tryFormat(dob, "PP")} />
        <Row label="Age" value={ageYears != null ? `${ageYears} years` : "—"} />
        <Row label="Gender" value={capitalize(student.gender)} />
        <Row label="Religion" value={student.religion ?? "—"} />
        <Row label="Nationality" value={student.nationality} />
        <Row label="Blood group" value={student.bloodGroup ?? "—"} />
        <Row label="B-Form" value={student.bForm ?? "—"} mono />
      </InfoCard>

      <InfoCard title="Contact">
        <Row label="Address" value={student.address ?? "—"} />
        <Row
          label="Emergency contact"
          value={student.emergencyContact ?? "—"}
        />
      </InfoCard>

      <InfoCard title="Pickup authorization">
        {student.pickupAuthorized && student.pickupAuthorized.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {student.pickupAuthorized.map((p, i) => (
              <span
                key={`${p}-${i}`}
                className="inline-flex items-center rounded-full bg-primary-100 px-2 py-0.5 text-xs font-medium text-primary-700"
              >
                {p}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            No pickup persons listed.
          </p>
        )}
      </InfoCard>

      {student.medicalNotes && (
        <InfoCard
          title="Medical notes"
          icon={<HeartPulse className="size-4 text-danger-fg" />}
        >
          <p className="whitespace-pre-line text-sm leading-relaxed text-foreground">
            {student.medicalNotes}
          </p>
        </InfoCard>
      )}
    </div>
  );
}

function InfoCard({
  title,
  icon,
  children,
}: {
  title: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
      <header className="flex items-center gap-2 border-b border-border-soft px-4 py-2.5">
        {icon}
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      </header>
      <div className="grid gap-2 px-4 py-3 text-sm">{children}</div>
    </section>
  );
}

function Row({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="grid grid-cols-[120px_1fr] gap-3">
      <span className="text-xs uppercase tracking-[0.1em] text-muted-foreground">
        {label}
      </span>
      <span className={cn("text-foreground", mono && "font-mono text-[12px]")}>
        {value || "—"}
      </span>
    </div>
  );
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/* -------------------------------------------------------------------------- */
/* Family                                                                     */
/* -------------------------------------------------------------------------- */

function FamilyTab({
  studentId,
  guardians,
  canManage,
}: {
  studentId: string;
  guardians: GuardianRow[];
  canManage: boolean;
}) {
  const utils = trpc.useUtils();
  const unlink = trpc.guardian.unlinkFromStudent.useMutation();
  const [removing, setRemoving] = React.useState<GuardianRow | null>(null);

  // Server resolves siblings via detectSiblings() and returns the
  // display fields so we don't need to fan out from the client.
  const siblingsQuery = trpc.student.siblings.useQuery({ id: studentId });
  const siblings = {
    isLoading: siblingsQuery.isLoading,
    rows: (siblingsQuery.data ?? []).map((row) => ({
      id: row.student.id,
      firstName: row.student.firstName,
      lastName: row.student.lastName,
      grNumber: row.student.grNumber,
      classLine:
        row.class?.name && row.section?.name
          ? `${row.class.name} · ${row.section.name}`
          : null,
      href: `/b/${row.student.branchId}/students/${row.student.id}`,
    })),
  };

  async function handleUnlink(g: GuardianRow) {
    try {
      await unlink.mutateAsync({
        guardianId: g.guardian.id,
        studentId,
      });
      toast.success(`${g.guardian.firstName} unlinked.`);
      setRemoving(null);
      await utils.student.getById.invalidate({ id: studentId });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not unlink");
    }
  }

  return (
    <div className="grid gap-4">
      <header className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">Guardians</h3>
        {canManage && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              toast.info(
                "Adding a guardian to an existing student lands in 8d. For now, edit the student or readmit if needed.",
              )
            }
          >
            Add guardian
          </Button>
        )}
      </header>

      {guardians.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border-soft bg-card px-4 py-8 text-center text-sm text-muted-foreground">
          No guardians linked yet.
        </p>
      ) : (
        <div className="grid gap-3">
          {guardians.map((g) => (
            <GuardianCard
              key={g.guardian.id}
              g={g}
              canManage={canManage}
              onRemove={() => setRemoving(g)}
            />
          ))}
        </div>
      )}

      <header className="mt-2 flex items-center gap-2">
        <h3 className="text-sm font-semibold text-foreground">Siblings</h3>
        <span className="text-xs text-muted-foreground">
          (from shared guardians)
        </span>
      </header>
      {siblings.isLoading ? (
        <Skeleton className="h-12 rounded-xl" />
      ) : siblings.rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border-soft bg-card px-4 py-6 text-center text-sm text-muted-foreground">
          No siblings detected.
        </p>
      ) : (
        <div className="grid gap-2">
          {siblings.rows.map((sib) => (
            <Link
              key={sib.id}
              href={sib.href}
              className="flex items-center gap-3 rounded-xl border border-border-soft bg-card px-3 py-2.5 transition-colors hover:border-primary-300 hover:bg-primary-50/40"
            >
              <div className="grid size-9 place-items-center rounded-full bg-primary-100 text-xs font-semibold text-primary-700">
                {initialsOf(sib.firstName, sib.lastName)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">
                  {sib.firstName} {sib.lastName}
                </p>
                <p className="text-xs text-muted-foreground">
                  {sib.classLine ?? sib.grNumber}
                </p>
              </div>
              <ChevronRight className="size-4 text-tertiary-foreground" />
            </Link>
          ))}
        </div>
      )}

      <AlertDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Unlink {removing?.guardian.firstName}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              The guardian record itself stays in the institution — only the link
              to this student is removed. You can relink them later if needed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={unlink.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-danger text-white hover:bg-danger-fg"
              disabled={unlink.isPending}
              onClick={() => removing && handleUnlink(removing)}
            >
              {unlink.isPending && <Loader2 className="size-4 animate-spin" />}
              Unlink
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function GuardianCard({
  g,
  canManage,
  onRemove,
}: {
  g: GuardianRow;
  canManage: boolean;
  onRemove: () => void;
}) {
  const guardian = g.guardian;
  return (
    <article className="rounded-xl border border-border-soft bg-card p-4 shadow-[0_1px_0_rgba(20,26,16,0.03)]">
      <header className="flex items-start gap-3">
        <div className="grid size-10 place-items-center rounded-full bg-primary-100 text-sm font-semibold text-primary-700">
          {initialsOf(guardian.firstName, guardian.lastName)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-sm font-semibold text-foreground">
              {guardian.firstName} {guardian.lastName}
            </h4>
            <span className="rounded-full bg-background-subtle px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
              {RELATIONSHIP_LABELS[guardian.relationship] ?? guardian.relationship}
            </span>
            {guardian.isPrimaryContact && (
              <span className="rounded-full bg-primary-100 px-2 py-0.5 text-[10px] font-semibold text-primary-700">
                Primary
              </span>
            )}
            {g.link.canPickup ? (
              <span className="inline-flex items-center gap-1 text-[10px] text-success-fg">
                <ShieldCheck className="size-3" /> Can pickup
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                <ShieldOff className="size-3" /> No pickup
              </span>
            )}
          </div>
          <dl className="mt-2 grid gap-1 text-xs text-muted-foreground sm:grid-cols-2">
            <div className="inline-flex items-center gap-1.5">
              <Phone className="size-3.5" />
              <span className="text-foreground">{guardian.phonePrimary}</span>
            </div>
            {guardian.email && (
              <div className="inline-flex items-center gap-1.5">
                <Mail className="size-3.5" />
                <span className="text-foreground">{guardian.email}</span>
              </div>
            )}
            {guardian.cnic && (
              <div className="inline-flex items-center gap-1.5">
                <IdCard className="size-3.5" />
                <span className="font-mono text-[12px] text-foreground">
                  {guardian.cnic}
                </span>
              </div>
            )}
            {guardian.occupation && (
              <div className="inline-flex items-center gap-1.5">
                <Briefcase className="size-3.5" />
                <span className="text-foreground">{guardian.occupation}</span>
              </div>
            )}
          </dl>
        </div>
        {canManage && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Unlink guardian"
            onClick={onRemove}
          >
            <Trash2 className="size-4 text-danger-fg" />
          </Button>
        )}
      </header>
    </article>
  );
}

/* -------------------------------------------------------------------------- */
/* Academic                                                                   */
/* -------------------------------------------------------------------------- */

const YEAR_END_LABELS: Record<string, string> = {
  enrolled: "Enrolled",
  promoted: "Promoted",
  failed: "Failed",
  withdrawn: "Withdrew",
  transferred: "Transferred",
};

function AcademicTab({
  student,
  history,
}: {
  student: StudentRow;
  history: HistoryRow[];
}) {
  const current = history[0] ?? null;
  return (
    <div className="grid gap-4">
      <InfoCard title="Current year">
        {current ? (
          <>
            <Row label="Academic year" value={current.year.name} />
            <Row
              label="Class · Section"
              value={`${current.class.name} · ${current.section.name}`}
            />
            <Row
              label="Roll number"
              value={current.row.rollNumber ?? student.rollNumber ?? "—"}
            />
            <Row
              label="Admission date"
              value={tryFormat(student.admissionDate, "PP")}
            />
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            Not assigned to a class yet.
          </p>
        )}
      </InfoCard>

      <TestScoresSection studentId={student.id} />

      <section className="rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
        <header className="border-b border-border-soft px-4 py-2.5">
          <h3 className="text-sm font-semibold text-foreground">Class history</h3>
        </header>
        {history.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">
            No class history yet.
          </p>
        ) : (
          <ol className="grid gap-3 p-4">
            {history.map((h) => (
              <li
                key={h.row.id}
                className="grid grid-cols-[12px_1fr_auto] items-start gap-3"
              >
                <span className="mt-1 size-3 rounded-full bg-primary-300 ring-4 ring-primary-50" />
                <div>
                  <p className="text-sm font-medium text-foreground">
                    {h.class.name} · {h.section.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {h.year.name}
                    {h.row.rollNumber != null
                      ? ` · Roll #${h.row.rollNumber}`
                      : ""}
                  </p>
                </div>
                <span className="rounded-full bg-background-subtle px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
                  {YEAR_END_LABELS[h.row.admissionStatusAtYear] ??
                    h.row.admissionStatusAtYear}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Test Scores                                                                */
/* -------------------------------------------------------------------------- */

// Class-test scores. Pulls the last 6 months of test results via
// classTest.studentMonthlyAverages, then renders two subsections:
// (1) per-subject averages with a tiny sparkline of recent percentages,
// (2) a flat list of the 10 most-recent test entries.
function TestScoresSection({ studentId }: { studentId: string }) {
  const monthFrom = React.useMemo(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 6);
    d.setDate(1);
    return d;
  }, []);
  const monthTo = React.useMemo(() => new Date(), []);
  const q = trpc.classTest.studentMonthlyAverages.useQuery({
    studentId,
    monthFrom,
    monthTo,
  });
  const [expanded, setExpanded] = React.useState<string | null>(null);

  if (q.isLoading) {
    return (
      <section className="rounded-xl border border-border-soft bg-card p-4 text-sm text-muted-foreground">
        Loading test scores…
      </section>
    );
  }
  const rows = q.data ?? [];
  if (rows.length === 0) {
    return (
      <section className="rounded-xl border border-border-soft bg-card">
        <header className="border-b border-border-soft px-4 py-2.5">
          <h3 className="text-sm font-semibold text-foreground">Test scores</h3>
        </header>
        <p className="px-4 py-6 text-center text-sm text-muted-foreground">
          No class-test marks recorded in the last six months.
        </p>
      </section>
    );
  }

  // Flatten recent tests across all subjects, sorted by date desc.
  const recent = rows
    .flatMap((s) =>
      s.marks.map((m) => ({
        subjectName: s.subjectName,
        ...m,
      })),
    )
    .sort((a, b) => (a.testDate < b.testDate ? 1 : -1))
    .slice(0, 10);

  return (
    <section className="rounded-xl border border-border-soft bg-card">
      <header className="border-b border-border-soft px-4 py-2.5">
        <h3 className="text-sm font-semibold text-foreground">Test scores</h3>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Last six months of class tests.
        </p>
      </header>

      <div className="grid gap-3 p-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Monthly averages
          </p>
          <ul className="mt-2 grid gap-2 md:grid-cols-2">
            {rows.map((s) => (
              <li
                key={s.subjectName}
                className="flex items-center justify-between gap-3 rounded-lg border border-border-soft bg-background-subtle px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">
                    {s.subjectName}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {s.totalTests} test{s.totalTests === 1 ? "" : "s"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Sparkline marks={s.marks} />
                  <span className="min-w-[3rem] text-right text-sm font-semibold tabular-nums text-foreground">
                    {s.averagePercent !== null
                      ? `${s.averagePercent.toFixed(0)}%`
                      : "—"}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Recent tests
          </p>
          <ul className="mt-2 divide-y divide-border-soft rounded-lg border border-border-soft">
            {recent.map((r, idx) => {
              const key = `${r.testDate}-${r.subjectName}-${idx}`;
              const isOpen = expanded === key;
              return (
                <li key={key}>
                  <button
                    type="button"
                    onClick={() => setExpanded(isOpen ? null : key)}
                    className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-background-subtle"
                  >
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate font-medium text-foreground">
                        {r.testName}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        {r.subjectName} · {r.testDate}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm tabular-nums text-foreground">
                      {r.isAbsent
                        ? "Absent"
                        : r.marksObtained !== null
                          ? `${r.marksObtained} / ${r.maxMarks}`
                          : "—"}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}

function Sparkline({
  marks,
}: {
  marks: {
    marksObtained: number | null;
    maxMarks: number;
    isAbsent: boolean;
  }[];
}) {
  // Most recent on the right.
  const points = marks
    .slice()
    .reverse()
    .map((m) =>
      m.isAbsent || m.marksObtained === null || m.maxMarks === 0
        ? null
        : (m.marksObtained / m.maxMarks) * 100,
    );
  if (points.length === 0) return null;
  const width = 60;
  const height = 18;
  const valid = points.filter((p): p is number => p !== null);
  if (valid.length === 0) {
    return <span className="text-[10px] text-muted-foreground">—</span>;
  }
  const step = points.length > 1 ? width / (points.length - 1) : 0;
  const path = points
    .map((p, i) => {
      const x = i * step;
      if (p === null) return null;
      const y = height - (p / 100) * height;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .filter(Boolean)
    .join(" ");
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden
    >
      <polyline
        points={path}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        className="text-primary-500"
      />
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* Documents                                                                  */
/* -------------------------------------------------------------------------- */

type DocCategory = "identification" | "academic" | "medical" | "legal" | "other";
const DOC_CATEGORY_LABELS: Record<DocCategory, string> = {
  identification: "Identification",
  academic: "Academic",
  medical: "Medical",
  legal: "Legal",
  other: "Other",
};

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function DocumentsTab({
  studentId,
  documents,
  canManage,
  onChanged,
}: {
  studentId: string;
  documents: DocumentRow[];
  canManage: boolean;
  onChanged: () => void | Promise<void>;
}) {
  const recordUpload = trpc.document.recordUpload.useMutation();
  const remove = trpc.document.delete.useMutation();
  const [uploadOpen, setUploadOpen] = React.useState(false);
  const [removing, setRemoving] = React.useState<DocumentRow | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [name, setName] = React.useState("");
  const [category, setCategory] = React.useState<DocCategory>("identification");
  const [file, setFile] = React.useState<File | null>(null);

  function reset() {
    setName("");
    setCategory("identification");
    setFile(null);
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      toast.error("Pick a file first");
      return;
    }
    if (!name.trim()) {
      toast.error("Document name is required");
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("entityType", "student");
      fd.append("entityId", studentId);
      const res = await fetch("/api/upload/document", {
        method: "POST",
        body: fd,
      });
      const json = (await res.json()) as
        | { url: string; mimeType: string; sizeBytes: number }
        | { error: string };
      if (!res.ok || !("url" in json)) {
        throw new Error(("error" in json && json.error) || "Upload failed");
      }
      await recordUpload.mutateAsync({
        entityType: "student",
        entityId: studentId,
        name: name.trim(),
        category,
        fileUrl: json.url,
        mimeType: json.mimeType,
        fileSizeBytes: json.sizeBytes,
      });
      toast.success("Document uploaded.");
      setUploadOpen(false);
      reset();
      await onChanged();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(d: DocumentRow) {
    try {
      await remove.mutateAsync({ id: d.id });
      toast.success("Document deleted.");
      setRemoving(null);
      await onChanged();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Delete failed");
    }
  }

  return (
    <div className="grid gap-3">
      <header className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">Documents</h3>
        {canManage && (
          <Button
            variant="action"
            size="sm"
            onClick={() => setUploadOpen(true)}
          >
            <Pencil className="size-4" /> Upload document
          </Button>
        )}
      </header>

      {documents.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border-soft bg-card px-4 py-8 text-center text-sm text-muted-foreground">
          No documents uploaded yet.
        </p>
      ) : (
        <ul className="grid gap-2">
          {documents.map((d) => (
            <li
              key={d.id}
              className="flex items-center gap-3 rounded-xl border border-border-soft bg-card px-3 py-2.5"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-sm font-medium text-foreground">
                    {d.name}
                  </span>
                  <span className="rounded-full bg-background-subtle px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
                    {DOC_CATEGORY_LABELS[d.category] ?? d.category}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Uploaded {tryFormat(d.createdAt, "PP")} · {formatBytes(d.fileSizeBytes)}
                </p>
              </div>
              <Button asChild variant="ghost" size="sm">
                <a href={d.fileUrl} target="_blank" rel="noreferrer">
                  View
                </a>
              </Button>
              {canManage && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Delete document"
                  onClick={() => setRemoving(d)}
                >
                  <Trash2 className="size-4 text-danger-fg" />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      <AlertDialog
        open={uploadOpen}
        onOpenChange={(o) => {
          setUploadOpen(o);
          if (!o) reset();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Upload document</AlertDialogTitle>
            <AlertDialogDescription>
              Up to 5 MB. Image (JPG / PNG / WEBP / HEIC) or PDF.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <form onSubmit={handleUpload} className="grid gap-3">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Document name (e.g. B-Form Copy)"
              className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as DocCategory)}
              className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
            >
              {Object.entries(DOC_CATEGORY_LABELS).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
            <input
              type="file"
              accept="image/*,application/pdf"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="text-sm file:mr-3 file:rounded-lg file:border file:border-input file:bg-background-subtle file:px-2.5 file:py-1.5 file:text-sm file:text-foreground hover:file:bg-primary-50"
            />
          </form>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={uploading}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleUpload}
              disabled={uploading}
              className="bg-action text-action-foreground hover:bg-action-hover"
            >
              {uploading && <Loader2 className="size-4 animate-spin" />}
              {uploading ? "Uploading…" : "Upload"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {removing?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the document and the file from storage.
              Cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={remove.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-danger text-white hover:bg-danger-fg"
              disabled={remove.isPending}
              onClick={() => removing && handleDelete(removing)}
            >
              {remove.isPending && <Loader2 className="size-4 animate-spin" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* History                                                                    */
/* -------------------------------------------------------------------------- */

function HistoryTab({
  student,
  history,
  branchName,
}: {
  student: StudentRow;
  history: HistoryRow[];
  branchName: string;
}) {
  // Derive coarse events from existing data. Real audit log lands later;
  // for now we render: admitted → class assignments → withdrawal /
  // reactivation → branch (current). Most dates are best-effort.
  type Event = { at: Date | null; title: string; body?: string };
  const events: Event[] = [];

  if (student.admissionDate) {
    events.push({
      at: new Date(student.admissionDate as unknown as string),
      title: "Admitted",
      body: `Branch: ${branchName}`,
    });
  }
  for (const h of history.slice().reverse()) {
    events.push({
      at: new Date(h.row.createdAt as unknown as string),
      title: `Assigned to ${h.class.name} · ${h.section.name}`,
      body: h.year.name,
    });
  }
  if (student.withdrawalDate) {
    events.push({
      at: new Date(student.withdrawalDate as unknown as string),
      title: "Withdrew",
      body: student.withdrawalReason ?? undefined,
    });
  }
  events.sort((a, b) => {
    if (!a.at) return 1;
    if (!b.at) return -1;
    return b.at.getTime() - a.at.getTime();
  });

  if (events.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border-soft bg-card px-4 py-8 text-center text-sm text-muted-foreground">
        Nothing recorded yet.
      </p>
    );
  }

  return (
    <ol className="grid gap-3">
      {events.map((e, i) => (
        <li
          key={i}
          className="grid grid-cols-[12px_1fr_auto] items-start gap-3 rounded-xl border border-border-soft bg-card px-4 py-3"
        >
          <span className="mt-1 size-3 rounded-full bg-primary-300 ring-4 ring-primary-50" />
          <div>
            <p className="text-sm font-medium text-foreground">{e.title}</p>
            {e.body && (
              <p className="mt-0.5 text-xs text-muted-foreground">{e.body}</p>
            )}
          </div>
          <span className="text-xs text-muted-foreground">
            {tryFormat(e.at, "PP")}
          </span>
        </li>
      ))}
    </ol>
  );
}
