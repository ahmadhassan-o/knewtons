// Staff profile shell: header (avatar, name, status, actions) + query-param
// tabs (Overview, Compensation, Classes, Documents, History). Compensation
// is restricted to owner + hr roles.
"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { format, differenceInYears } from "date-fns";
import {
  Pencil,
  ArrowLeftRight,
  Activity,
  ArrowLeft,
  ChevronRight,
  Phone,
  Mail,
  IdCard,
  ShieldAlert,
  Trash2,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@/server/routers/_app";
import { trpc } from "@/lib/trpc";

type StaffData = inferRouterOutputs<AppRouter>["staff"]["getById"];
import { cn } from "@/lib/utils";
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
import { StaffEditDialog } from "./staff-edit-dialog";
import { StaffTransferDialog } from "./staff-transfer-dialog";
import { StaffStatusDialog } from "./staff-status-dialog";

type EmploymentStatus = "active" | "on_leave" | "resigned" | "terminated";

type TabId = "overview" | "compensation" | "classes" | "documents" | "history";

const TABS: { id: TabId; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "compensation", label: "Compensation" },
  { id: "classes", label: "Classes" },
  { id: "documents", label: "Documents" },
  { id: "history", label: "History" },
];

const STATUS_PILL: Record<EmploymentStatus, { label: string; className: string }> = {
  active: {
    label: "Active",
    className: "bg-success-bg text-success-fg ring-success/20",
  },
  on_leave: {
    label: "On leave",
    className: "bg-warning-bg text-warning-fg ring-warning/20",
  },
  resigned: {
    label: "Resigned",
    className: "bg-background-subtle text-muted-foreground ring-border-soft",
  },
  terminated: {
    label: "Terminated",
    className: "bg-danger-bg text-danger-fg ring-danger/20",
  },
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

function formatPKR(n: number | null): string {
  if (n == null) return "—";
  // Pakistani lakh comma format: 12,34,567
  const fixed = n.toFixed(0);
  const [int, dec] = fixed.split(".");
  const last3 = int.slice(-3);
  const rest = int.slice(0, -3);
  const grouped = rest
    ? rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + last3
    : last3;
  return `Rs ${grouped}${dec ? "." + dec : ""}`;
}

export function StaffProfile({
  branchId,
  staffId,
  canManage,
  canViewCompensation,
}: {
  branchId: string;
  staffId: string;
  canManage: boolean;
  canViewCompensation: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const params = useSearchParams();
  const utils = trpc.useUtils();

  const tab = (params.get("tab") ?? "overview") as TabId;
  const wantsEdit = params.get("edit") === "1";

  const staffQuery = trpc.staff.getById.useQuery({ id: staffId });
  const branchesQuery = trpc.branch.list.useQuery({ includeInactive: true });
  const softDelete = trpc.staff.softDelete.useMutation();

  const [editOpen, setEditOpen] = React.useState(false);
  const [transferOpen, setTransferOpen] = React.useState(false);
  const [statusOpen, setStatusOpen] = React.useState(false);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [deleteReason, setDeleteReason] = React.useState("");

  async function handleSoftDelete() {
    try {
      await softDelete.mutateAsync({
        staffId,
        reason: deleteReason.trim() || undefined,
      });
      toast.success("Staff member moved to archive.");
      setConfirmDelete(false);
      setDeleteReason("");
      await utils.staff.list.invalidate();
      router.push(`/b/${branchId}/staff`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not delete staff");
    }
  }

  React.useEffect(() => {
    if (wantsEdit && staffQuery.data && canManage) {
      setEditOpen(true);
      const next = new URLSearchParams(params.toString());
      next.delete("edit");
      router.replace(
        next.toString() ? `${pathname}?${next.toString()}` : pathname,
        { scroll: false },
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantsEdit, staffQuery.data, canManage]);

  if (staffQuery.isLoading) {
    return (
      <div className="grid gap-4">
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-10 rounded-lg" />
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    );
  }

  if (!staffQuery.data) {
    return (
      <div className="rounded-2xl border border-dashed border-border-soft bg-card px-6 py-14 text-center">
        <h2 className="text-base font-semibold text-foreground">
          Staff member not found
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          They may have been transferred or removed.
        </p>
        <Button asChild variant="ghost" className="mt-3">
          <Link href={`/b/${branchId}/staff`}>
            <ArrowLeft className="size-4" /> Back to staff
          </Link>
        </Button>
      </div>
    );
  }

  const s = staffQuery.data;
  const branch = (branchesQuery.data ?? []).find(
    (r) => r.branch.id === s.branchId,
  );
  const status = s.employmentStatus as EmploymentStatus;
  const statusMeta = STATUS_PILL[status] ?? STATUS_PILL.active;

  const dob = s.dateOfBirth ? new Date(s.dateOfBirth as unknown as string) : null;
  const age = dob ? differenceInYears(new Date(), dob) : null;
  const joined = s.joiningDate
    ? new Date(s.joiningDate as unknown as string)
    : null;

  function setTab(next: TabId) {
    const url = new URLSearchParams(params.toString());
    if (next === "overview") url.delete("tab");
    else url.set("tab", next);
    router.replace(
      url.toString() ? `${pathname}?${url.toString()}` : pathname,
      { scroll: false },
    );
  }

  return (
    <div>
      <div className="mb-3">
        <Link
          href={`/b/${branchId}/staff`}
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-primary-700"
        >
          <ArrowLeft className="size-3.5" />
          Staff
          <ChevronRight className="size-3 opacity-60" />
          <span className="truncate">
            {s.firstName} {s.lastName}
          </span>
        </Link>
      </div>

      <header className="grid gap-4 rounded-2xl border border-border-soft bg-card p-5 shadow-[0_1px_0_rgba(20,26,16,0.03)] sm:grid-cols-[auto_1fr_auto] sm:items-start">
        <div className="grid size-20 place-items-center rounded-full bg-primary-100 text-xl font-semibold text-primary-700 ring-1 ring-border-soft">
          {s.photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={s.photoUrl}
              alt=""
              className="size-20 rounded-full object-cover"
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
              {s.staffIdNumber}
            </span>
            <span
              className={cn(
                "inline-flex h-5 items-center rounded-full px-2 text-[11px] font-medium ring-1 ring-inset",
                statusMeta.className,
              )}
            >
              {statusMeta.label}
            </span>
            <span
              className={cn(
                "inline-flex h-5 items-center rounded-full px-2 text-[11px] font-medium ring-1 ring-inset",
                s.isTeaching
                  ? "bg-primary-100 text-primary-700 ring-primary-200"
                  : "bg-accent/15 text-foreground ring-accent/30",
              )}
            >
              {s.isTeaching ? "Teaching" : "Non-teaching"}
            </span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {s.designation}
            {s.department ? ` · ${s.department}` : ""}
          </p>
          <p className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            <span>Joined: {tryFormat(joined, "PP")}</span>
            <span aria-hidden>·</span>
            <span>Branch: {branch?.branch.name ?? "—"}</span>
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
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setStatusOpen(true)}
            >
              <Activity className="size-4" /> Change status
            </Button>
          </div>
        )}
      </header>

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
                  layoutId="active-staff-tab"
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
          <OverviewTab staff={s} ageYears={age} dob={dob} />
        )}
        {tab === "compensation" && (
          <CompensationTab staff={s} canView={canViewCompensation} />
        )}
        {tab === "classes" && <ClassesTab staffId={staffId} />}
        {tab === "documents" && (
          <DocumentsTab
            staffId={staffId}
            canManage={canManage}
            onChanged={() => utils.staff.getById.invalidate({ id: staffId })}
          />
        )}
        {tab === "history" && (
          <HistoryTab
            joined={joined}
            branchName={branch?.branch.name ?? "—"}
            status={status}
          />
        )}
      </section>

      {/* Phase J — danger zone. Soft delete also deactivates the
           linked user's memberships so the archived staff member
           can no longer sign in. */}
      {canManage && (
        <section className="mt-6 rounded-2xl border border-danger/30 bg-danger-bg/20 p-5">
          <header className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-danger-fg">
                Danger zone
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Archive this staff member. Their record is preserved but
                they&apos;re removed from active rosters and lose
                institution access. Restore them from{" "}
                <Link
                  href={`/b/${branchId}/staff/archive`}
                  className="underline hover:text-primary-700"
                >
                  the archive
                </Link>
                .
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="shrink-0 border-danger/40 text-danger-fg hover:bg-danger-bg"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 className="size-4" /> Delete staff
            </Button>
          </header>
        </section>
      )}

      {canManage && (
        <>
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
                  Their employment history and records are preserved. If they
                  have a sign-in account, it will be revoked from this
                  institution.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <textarea
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                rows={2}
                placeholder="Optional reason"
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
                  Delete staff
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <StaffEditDialog
            open={editOpen}
            onOpenChange={setEditOpen}
            staffId={staffId}
            initial={{
              firstName: s.firstName,
              lastName: s.lastName,
              designation: s.designation,
              department: s.department,
              isTeaching: s.isTeaching,
              phone: s.phonePrimary,
              email: s.email,
              cnic: s.cnic,
              dateOfBirth:
                typeof s.dateOfBirth === "string"
                  ? (s.dateOfBirth as string).slice(0, 10)
                  : s.dateOfBirth
                    ? tryFormat(s.dateOfBirth, "yyyy-MM-dd")
                    : null,
              gender: s.gender,
              address: s.address,
              qualifications: s.qualifications,
              emergencyContact: s.emergencyContact,
            }}
            onSaved={() => utils.staff.getById.invalidate({ id: staffId })}
          />
          <StaffTransferDialog
            open={transferOpen}
            onOpenChange={setTransferOpen}
            staffId={staffId}
            staffName={`${s.firstName} ${s.lastName}`}
            currentBranchId={branchId}
          />
          <StaffStatusDialog
            open={statusOpen}
            onOpenChange={setStatusOpen}
            staffId={staffId}
            staffName={`${s.firstName} ${s.lastName}`}
            currentStatus={status}
          />
        </>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Overview                                                                   */
/* -------------------------------------------------------------------------- */

function OverviewTab({
  staff,
  ageYears,
  dob,
}: {
  staff: StaffData;
  ageYears: number | null;
  dob: Date | null;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <InfoCard title="Personal information">
        <Row label="Date of birth" value={tryFormat(dob, "PP")} />
        <Row label="Age" value={ageYears != null ? `${ageYears} years` : "—"} />
        <Row label="Gender" value={staff.gender ? capitalize(staff.gender) : "—"} />
        <Row label="CNIC" value={staff.cnic ?? "—"} mono />
      </InfoCard>

      <InfoCard title="Contact">
        <Row
          label="Phone"
          value={
            <span className="inline-flex items-center gap-1.5">
              <Phone className="size-3.5 text-tertiary-foreground" />
              {staff.phonePrimary}
            </span>
          }
        />
        {staff.phoneSecondary && (
          <Row
            label="Phone (alt)"
            value={
              <span className="inline-flex items-center gap-1.5">
                <Phone className="size-3.5 text-tertiary-foreground" />
                {staff.phoneSecondary}
              </span>
            }
          />
        )}
        <Row
          label="Email"
          value={
            staff.email ? (
              <span className="inline-flex items-center gap-1.5">
                <Mail className="size-3.5 text-tertiary-foreground" />
                {staff.email}
              </span>
            ) : (
              "—"
            )
          }
        />
        <Row label="Address" value={staff.address ?? "—"} />
      </InfoCard>

      <InfoCard title="Emergency contact">
        <p className="text-sm text-foreground">
          {staff.emergencyContact ?? "—"}
        </p>
      </InfoCard>

      {staff.qualifications && (
        <InfoCard title="Qualifications" icon={<IdCard className="size-4" />}>
          <p className="whitespace-pre-line text-sm leading-relaxed text-foreground">
            {staff.qualifications}
          </p>
        </InfoCard>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Compensation                                                               */
/* -------------------------------------------------------------------------- */

function CompensationTab({
  staff,
  canView,
}: {
  staff: StaffData;
  canView: boolean;
}) {
  if (!canView) {
    return (
      <div className="rounded-2xl border border-dashed border-border-soft bg-card px-6 py-14 text-center">
        <ShieldAlert className="mx-auto size-8 text-tertiary-foreground" />
        <h3 className="mt-3 text-base font-semibold text-foreground">
          Restricted access
        </h3>
        <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
          Compensation is visible only to owners and HR.
        </p>
      </div>
    );
  }
  const salaryNum = staff.salary != null ? Number(staff.salary) : null;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <InfoCard title="Compensation">
        <Row label="Monthly salary" value={formatPKR(salaryNum)} />
        <Row
          label="Bank account"
          value={staff.bankAccount ?? "—"}
          mono={!!staff.bankAccount}
        />
      </InfoCard>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Classes                                                                    */
/* -------------------------------------------------------------------------- */

function ClassesTab({ staffId }: { staffId: string }) {
  // Lightweight derivation: ask the staff record for its branch, then walk
  // class.listForBranch and find sections where classTeacherId matches.
  // A dedicated "classes-for-teacher" procedure can replace this later.
  const staffQuery = trpc.staff.getById.useQuery({ id: staffId });
  const branchId = staffQuery.data?.branchId ?? "";
  const classesQuery = trpc.class.listForBranch.useQuery(
    { branchId },
    { enabled: !!branchId },
  );

  if (!staffQuery.data) {
    return <Skeleton className="h-32 rounded-xl" />;
  }
  if (!classesQuery.data) {
    return <Skeleton className="h-32 rounded-xl" />;
  }

  // sections.classTeacherId references users.id (not staff.id), so we
  // match through the staff member's linked user id.
  const userId = staffQuery.data.userId;
  type Section = {
    id: string;
    name: string;
    classTeacherId: string | null;
  };
  type ClassWithSections = {
    id: string;
    name: string;
    sections: Section[];
  };
  const own: { className: string; sectionName: string }[] = [];
  if (userId) {
    for (const c of classesQuery.data as unknown as ClassWithSections[]) {
      for (const sec of c.sections ?? []) {
        if (sec.classTeacherId === userId) {
          own.push({ className: c.name, sectionName: sec.name });
        }
      }
    }
  }

  return (
    <div className="grid gap-4">
      <section className="rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
        <header className="border-b border-border-soft px-4 py-2.5">
          <h3 className="text-sm font-semibold text-foreground">
            Class teacher of
          </h3>
        </header>
        {own.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">
            Not assigned as class teacher to any section.
          </p>
        ) : (
          <ul className="grid gap-2 p-4">
            {own.map((row, i) => (
              <li
                key={`${row.className}-${row.sectionName}-${i}`}
                className="rounded-lg border border-border-soft bg-background-subtle/40 px-3 py-2 text-sm"
              >
                <span className="font-medium text-foreground">
                  {row.className} · {row.sectionName}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="rounded-xl border border-dashed border-border-soft bg-card px-4 py-3 text-xs text-muted-foreground">
        Subject teaching assignments coming with Phase D — Exams.
      </p>
    </div>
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
  staffId,
  canManage,
  onChanged,
}: {
  staffId: string;
  canManage: boolean;
  onChanged: () => void | Promise<void>;
}) {
  const docsQuery = trpc.document.listForEntity.useQuery({
    entityType: "staff",
    entityId: staffId,
  });
  const recordUpload = trpc.document.recordUpload.useMutation();
  const remove = trpc.document.delete.useMutation();
  const [uploadOpen, setUploadOpen] = React.useState(false);
  const [removing, setRemoving] = React.useState<
    NonNullable<typeof docsQuery.data>[number] | null
  >(null);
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
      fd.append("entityType", "staff");
      fd.append("entityId", staffId);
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
        entityType: "staff",
        entityId: staffId,
        name: name.trim(),
        category,
        fileUrl: json.url,
        mimeType: json.mimeType,
        fileSizeBytes: json.sizeBytes,
      });
      toast.success("Document uploaded.");
      setUploadOpen(false);
      reset();
      await docsQuery.refetch();
      await onChanged();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(d: NonNullable<typeof docsQuery.data>[number]) {
    try {
      await remove.mutateAsync({ id: d.id });
      toast.success("Document deleted.");
      setRemoving(null);
      await docsQuery.refetch();
      await onChanged();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Delete failed");
    }
  }

  const documents = docsQuery.data ?? [];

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

      {docsQuery.isLoading ? (
        <Skeleton className="h-24 rounded-xl" />
      ) : documents.length === 0 ? (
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
                    {DOC_CATEGORY_LABELS[d.category as DocCategory] ?? d.category}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Uploaded {tryFormat(d.createdAt, "PP")} ·{" "}
                  {formatBytes(d.fileSizeBytes)}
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
              placeholder="Document name (e.g. CNIC Copy)"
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
  joined,
  branchName,
  status,
}: {
  joined: Date | null;
  branchName: string;
  status: EmploymentStatus;
}) {
  type Event = { at: Date | null; title: string; body?: string };
  const events: Event[] = [];
  if (joined) {
    events.push({
      at: joined,
      title: "Joined",
      body: `Branch: ${branchName}`,
    });
  }
  if (status === "resigned" || status === "terminated") {
    events.push({
      at: null,
      title: status === "resigned" ? "Resigned" : "Terminated",
      body: "Institution access revoked.",
    });
  }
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

/* -------------------------------------------------------------------------- */
/* Reusable atoms                                                             */
/* -------------------------------------------------------------------------- */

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
