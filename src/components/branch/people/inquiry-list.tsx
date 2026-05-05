// Inquiries list — kanban (default) + table views. URL-driven filter
// state. Click a card / row to open the detail dialog. Status changes
// happen via per-card menus (drag-and-drop is a future enhancement;
// keeping the dependency footprint small for now).
"use client";
import * as React from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { formatDistanceToNowStrict, format } from "date-fns";
import {
  Plus,
  Search,
  X,
  LayoutGrid,
  Table as TableIcon,
  MoreVertical,
  ChevronRight,
  Loader2,
  UserCheck,
  UserX,
  Edit,
  Phone,
  Mail,
  IdCard,
  ArrowRight,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { InquiryDialog } from "./inquiry-dialog";
import { InquiryConvertDialog } from "./inquiry-convert-dialog";

type InquiryStatus =
  | "new"
  | "contacted"
  | "test_scheduled"
  | "tested"
  | "admitted"
  | "rejected"
  | "withdrew";

type InquirySource =
  | "walk_in"
  | "phone"
  | "referral"
  | "website"
  | "social_media"
  | "other";

const SOURCE_LABELS: Record<InquirySource, string> = {
  walk_in: "Walk-in",
  phone: "Phone",
  referral: "Referral",
  website: "Website",
  social_media: "Social",
  other: "Other",
};

const KANBAN_COLUMNS: { id: InquiryStatus; label: string }[] = [
  { id: "new", label: "New" },
  { id: "contacted", label: "Contacted" },
  { id: "test_scheduled", label: "Test scheduled" },
  { id: "tested", label: "Tested" },
  { id: "admitted", label: "Decided" },
];

const STATUS_TRANSITIONS: Record<
  InquiryStatus,
  { to: InquiryStatus; label: string }[]
> = {
  new: [{ to: "contacted", label: "Move to Contacted" }],
  contacted: [{ to: "test_scheduled", label: "Move to Test scheduled" }],
  test_scheduled: [{ to: "tested", label: "Move to Tested" }],
  tested: [{ to: "admitted", label: "Move to Admitted" }],
  admitted: [],
  rejected: [],
  withdrew: [],
};

type Inquiry = {
  id: string;
  branchId: string;
  studentFirstName: string;
  studentLastName: string;
  studentDateOfBirth: string | null;
  intendedClassId: string | null;
  parentName: string;
  parentPhone: string;
  parentEmail: string | null;
  parentCnic: string | null;
  address: string | null;
  previousSchool: string | null;
  inquirySource: InquirySource;
  referredBy: string | null;
  notes: string | null;
  status: InquiryStatus;
  nextFollowupDate: string | null;
  assignedToUserId: string | null;
  convertedToStudentId: string | null;
  createdAt: string | Date;
  updatedAt: string | Date;
};

export function InquiryList({
  branchId,
  canManage,
  currentUserId,
}: {
  branchId: string;
  canManage: boolean;
  currentUserId: string;
}) {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const params = useSearchParams();

  const view = (params.get("view") ?? "kanban") as "kanban" | "table";
  const sourceFilter = (params.get("source") ?? "all") as InquirySource | "all";
  const onlyMine = params.get("mine") === "1";
  const search = params.get("q") ?? "";

  const [searchInput, setSearchInput] = React.useState(search);
  React.useEffect(() => setSearchInput(search), [search]);
  React.useEffect(() => {
    if (searchInput === search) return;
    const t = setTimeout(() => {
      const next = new URLSearchParams(params.toString());
      if (searchInput.trim()) next.set("q", searchInput.trim());
      else next.delete("q");
      router.replace(`${pathname}?${next.toString()}`, { scroll: false });
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  function setParam(key: string, value: string | null) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  }

  function clearFilters() {
    setSearchInput("");
    router.replace(pathname, { scroll: false });
  }

  const inquiriesQuery = trpc.admission.listInquiries.useQuery({
    branchId,
    assignedToMe: onlyMine || undefined,
  });

  const utils = trpc.useUtils();

  const allRows: Inquiry[] = React.useMemo(() => {
    const raw = inquiriesQuery.data ?? [];
    let filtered = raw as unknown as Inquiry[];
    if (sourceFilter !== "all") {
      filtered = filtered.filter((r) => r.inquirySource === sourceFilter);
    }
    if (search) {
      const q = search.toLowerCase();
      filtered = filtered.filter(
        (r) =>
          `${r.studentFirstName} ${r.studentLastName}`
            .toLowerCase()
            .includes(q) ||
          r.parentName.toLowerCase().includes(q) ||
          r.parentPhone.includes(q),
      );
    }
    return filtered;
  }, [inquiriesQuery.data, sourceFilter, search]);

  const activeRows = allRows.filter(
    (r) => r.status !== "rejected" && r.status !== "withdrew",
  );

  const [createOpen, setCreateOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Inquiry | null>(null);
  const [detail, setDetail] = React.useState<Inquiry | null>(null);

  const anyFilterActive = !!search || sourceFilter !== "all" || onlyMine;

  return (
    <>
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            Admission inquiries
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {inquiriesQuery.isLoading
              ? "Loading…"
              : `${activeRows.length} active inquir${
                  activeRows.length === 1 ? "y" : "ies"
                }`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ViewToggle
            view={view}
            onChange={(v) => setParam("view", v === "kanban" ? null : v)}
          />
          {canManage && (
            <Button variant="action" onClick={() => setCreateOpen(true)}>
              <Plus className="size-4" /> Log inquiry
            </Button>
          )}
        </div>
      </header>

      <section className="mt-5 grid gap-2.5 rounded-xl border border-border-soft bg-card p-3 sm:grid-cols-[minmax(200px,1fr)_minmax(140px,180px)_auto_auto]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-tertiary-foreground" />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by name or phone"
            className="pl-9"
          />
        </div>
        <select
          value={sourceFilter}
          onChange={(e) =>
            setParam(
              "source",
              e.target.value === "all" ? null : e.target.value,
            )
          }
          className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
        >
          <option value="all">All sources</option>
          {Object.entries(SOURCE_LABELS).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <label className="inline-flex items-center gap-2 rounded-lg border border-border-soft bg-card px-3 py-2 text-sm text-foreground">
          <input
            type="checkbox"
            checked={onlyMine}
            onChange={(e) => setParam("mine", e.target.checked ? "1" : null)}
            className="size-3.5 accent-primary-600"
          />
          Assigned to me
        </label>
        {anyFilterActive ? (
          <button
            type="button"
            onClick={clearFilters}
            className="inline-flex items-center justify-center gap-1 self-stretch rounded-lg px-3 text-sm font-medium text-primary-700 hover:bg-primary-50"
          >
            <X className="size-4" /> Clear
          </button>
        ) : (
          <span aria-hidden />
        )}
      </section>

      <div className="mt-5">
        {inquiriesQuery.isLoading ? (
          <div className="grid gap-2">
            <Skeleton className="h-32 rounded-xl" />
            <Skeleton className="h-32 rounded-xl" />
          </div>
        ) : view === "kanban" ? (
          <KanbanView
            rows={allRows}
            canManage={canManage}
            currentUserId={currentUserId}
            onOpen={setDetail}
            onChanged={() =>
              utils.admission.listInquiries.invalidate({ branchId })
            }
          />
        ) : (
          <TableView
            rows={allRows}
            onOpen={setDetail}
            currentUserId={currentUserId}
          />
        )}
      </div>

      <InquiryDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        branchId={branchId}
      />
      <InquiryDialog
        open={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
        branchId={branchId}
        initial={
          editing
            ? {
                id: editing.id,
                studentFirstName: editing.studentFirstName,
                studentLastName: editing.studentLastName,
                studentDateOfBirth: editing.studentDateOfBirth ?? "",
                intendedClassId: editing.intendedClassId ?? "",
                parentName: editing.parentName,
                parentPhone: editing.parentPhone,
                parentEmail: editing.parentEmail ?? "",
                parentCnic: editing.parentCnic ?? "",
                address: editing.address ?? "",
                previousSchool: editing.previousSchool ?? "",
                inquirySource: editing.inquirySource,
                referredBy: editing.referredBy ?? "",
                notes: editing.notes ?? "",
                nextFollowupDate: editing.nextFollowupDate ?? "",
              }
            : undefined
        }
      />

      {detail && (
        <InquiryDetailDialog
          inquiry={detail}
          branchId={branchId}
          canManage={canManage}
          currentUserId={currentUserId}
          onClose={() => setDetail(null)}
          onEdit={() => {
            setEditing(detail);
            setDetail(null);
          }}
          onChanged={() =>
            utils.admission.listInquiries.invalidate({ branchId })
          }
        />
      )}
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Kanban                                                                     */
/* -------------------------------------------------------------------------- */

function KanbanView({
  rows,
  canManage,
  currentUserId,
  onOpen,
  onChanged,
}: {
  rows: Inquiry[];
  canManage: boolean;
  currentUserId: string;
  onOpen: (i: Inquiry) => void;
  onChanged: () => void | Promise<void>;
}) {
  const grouped = React.useMemo(() => {
    const map: Record<InquiryStatus, Inquiry[]> = {
      new: [],
      contacted: [],
      test_scheduled: [],
      tested: [],
      admitted: [],
      rejected: [],
      withdrew: [],
    };
    for (const r of rows) map[r.status].push(r);
    return map;
  }, [rows]);

  return (
    <div className="grid grid-flow-col gap-3 overflow-x-auto pb-2 [grid-auto-columns:minmax(260px,1fr)] sm:grid-flow-row sm:grid-cols-3 lg:grid-cols-5">
      {KANBAN_COLUMNS.map((col) => {
        const items =
          col.id === "admitted"
            ? [
                ...grouped.admitted,
                ...grouped.rejected,
                ...grouped.withdrew,
              ]
            : grouped[col.id];
        return (
          <section
            key={col.id}
            className="flex min-h-[300px] flex-col gap-2 rounded-xl border border-border-soft bg-background-subtle/40 p-3"
          >
            <header className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-foreground">
                {col.label}
              </h3>
              <span className="rounded-full bg-card px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                {items.length}
              </span>
            </header>
            <div className="grid gap-2">
              {items.map((it) => (
                <KanbanCard
                  key={it.id}
                  inquiry={it}
                  canManage={canManage}
                  currentUserId={currentUserId}
                  onOpen={() => onOpen(it)}
                  onChanged={onChanged}
                />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function KanbanCard({
  inquiry,
  canManage,
  currentUserId,
  onOpen,
  onChanged,
}: {
  inquiry: Inquiry;
  canManage: boolean;
  currentUserId: string;
  onOpen: () => void;
  onChanged: () => void | Promise<void>;
}) {
  const update = trpc.admission.updateInquiry.useMutation();

  async function moveTo(status: InquiryStatus) {
    try {
      await update.mutateAsync({ id: inquiry.id, status });
      toast.success("Status updated.");
      await onChanged();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Update failed");
    }
  }

  const created = new Date(inquiry.createdAt as string);
  const ageStr = Number.isNaN(created.getTime())
    ? ""
    : `${formatDistanceToNowStrict(created)} old`;

  const statusToneMap: Record<InquiryStatus, string> = {
    new: "bg-info-bg text-info-fg",
    contacted: "bg-warning-bg text-warning-fg",
    test_scheduled: "bg-warning-bg text-warning-fg",
    tested: "bg-warning-bg text-warning-fg",
    admitted: "bg-success-bg text-success-fg",
    rejected: "bg-danger-bg text-danger-fg",
    withdrew: "bg-background-subtle text-muted-foreground",
  };
  const decidedTag =
    inquiry.status === "admitted"
      ? "Admitted"
      : inquiry.status === "rejected"
        ? "Rejected"
        : inquiry.status === "withdrew"
          ? "Withdrew"
          : null;

  return (
    <motion.article
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="cursor-pointer rounded-xl border border-border-soft bg-card p-3 shadow-[0_1px_0_rgba(20,26,16,0.03)] transition-colors hover:border-primary-300"
      onClick={onOpen}
      tabIndex={0}
      role="button"
      onKeyDown={(e) => {
        if (e.key === "Enter") onOpen();
      }}
    >
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-foreground">
            {inquiry.studentFirstName} {inquiry.studentLastName}
          </p>
          {decidedTag && (
            <span
              className={cn(
                "mt-1 inline-flex h-5 items-center rounded-full px-2 text-[10px] font-medium",
                statusToneMap[inquiry.status],
              )}
            >
              {decidedTag}
            </span>
          )}
        </div>
        {canManage && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Card actions"
                onClick={(e) => e.stopPropagation()}
              >
                <MoreVertical className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="min-w-44"
              onClick={(e) => e.stopPropagation()}
            >
              <DropdownMenuLabel>Move to…</DropdownMenuLabel>
              {STATUS_TRANSITIONS[inquiry.status].length === 0 && (
                <DropdownMenuItem disabled>
                  Final status
                </DropdownMenuItem>
              )}
              {STATUS_TRANSITIONS[inquiry.status].map((t) => (
                <DropdownMenuItem
                  key={t.to}
                  onSelect={() => moveTo(t.to)}
                >
                  {t.label}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => onOpen()}>
                Open details
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </header>
      <p className="mt-2 truncate text-xs text-muted-foreground">
        {inquiry.intendedClassId ? "Intended class set" : "No class chosen"}
      </p>
      <p className="mt-1 truncate text-xs text-foreground">
        {inquiry.parentName}
      </p>
      <p className="text-xs text-muted-foreground">{inquiry.parentPhone}</p>
      <footer className="mt-2 flex items-center justify-between text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
        <span>{SOURCE_LABELS[inquiry.inquirySource]}</span>
        <span>{ageStr}</span>
      </footer>
      {inquiry.assignedToUserId === currentUserId && (
        <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-primary-100 px-2 py-0.5 text-[10px] font-semibold text-primary-700">
          <UserCheck className="size-3" /> Yours
        </span>
      )}
    </motion.article>
  );
}

/* -------------------------------------------------------------------------- */
/* Table                                                                      */
/* -------------------------------------------------------------------------- */

function TableView({
  rows,
  onOpen,
  currentUserId,
}: {
  rows: Inquiry[];
  onOpen: (i: Inquiry) => void;
  currentUserId: string;
}) {
  if (rows.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-border-soft bg-card px-6 py-10 text-center text-sm text-muted-foreground">
        No inquiries match these filters.
      </p>
    );
  }
  return (
    <div className="overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Student</TableHead>
            <TableHead>Parent</TableHead>
            <TableHead>Phone</TableHead>
            <TableHead>Source</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Created</TableHead>
            <TableHead>Assigned</TableHead>
            <TableHead className="w-9" aria-label="Actions" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow
              key={r.id}
              className="cursor-pointer hover:bg-primary-50/40"
              onClick={() => onOpen(r)}
            >
              <TableCell className="font-medium text-foreground">
                {r.studentFirstName} {r.studentLastName}
              </TableCell>
              <TableCell className="text-muted-foreground">
                {r.parentName}
              </TableCell>
              <TableCell className="text-muted-foreground tabular-nums">
                {r.parentPhone}
              </TableCell>
              <TableCell className="text-muted-foreground">
                {SOURCE_LABELS[r.inquirySource]}
              </TableCell>
              <TableCell>
                <StatusBadge status={r.status} />
              </TableCell>
              <TableCell className="text-muted-foreground">
                {format(new Date(r.createdAt as string), "PP")}
              </TableCell>
              <TableCell className="text-muted-foreground">
                {r.assignedToUserId
                  ? r.assignedToUserId === currentUserId
                    ? "You"
                    : "Other"
                  : "—"}
              </TableCell>
              <TableCell>
                <ChevronRight className="size-4 text-tertiary-foreground" />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function StatusBadge({ status }: { status: InquiryStatus }) {
  const labels: Record<InquiryStatus, { label: string; className: string }> = {
    new: { label: "New", className: "bg-info-bg text-info-fg" },
    contacted: {
      label: "Contacted",
      className: "bg-primary-100 text-primary-700",
    },
    test_scheduled: {
      label: "Test scheduled",
      className: "bg-warning-bg text-warning-fg",
    },
    tested: { label: "Tested", className: "bg-warning-bg text-warning-fg" },
    admitted: {
      label: "Admitted",
      className: "bg-success-bg text-success-fg",
    },
    rejected: {
      label: "Rejected",
      className: "bg-danger-bg text-danger-fg",
    },
    withdrew: {
      label: "Withdrew",
      className: "bg-background-subtle text-muted-foreground",
    },
  };
  const meta = labels[status];
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center rounded-full px-2 text-[11px] font-medium",
        meta.className,
      )}
    >
      {meta.label}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* View toggle                                                                */
/* -------------------------------------------------------------------------- */

function ViewToggle({
  view,
  onChange,
}: {
  view: "kanban" | "table";
  onChange: (v: "kanban" | "table") => void;
}) {
  return (
    <div className="inline-flex items-center rounded-lg border border-border-soft bg-card p-0.5">
      <button
        type="button"
        onClick={() => onChange("kanban")}
        className={cn(
          "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium",
          view === "kanban"
            ? "bg-primary-100 text-primary-700"
            : "text-muted-foreground hover:text-foreground",
        )}
      >
        <LayoutGrid className="size-3.5" /> Kanban
      </button>
      <button
        type="button"
        onClick={() => onChange("table")}
        className={cn(
          "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium",
          view === "table"
            ? "bg-primary-100 text-primary-700"
            : "text-muted-foreground hover:text-foreground",
        )}
      >
        <TableIcon className="size-3.5" /> Table
      </button>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Detail dialog                                                              */
/* -------------------------------------------------------------------------- */

function InquiryDetailDialog({
  inquiry,
  branchId,
  canManage,
  currentUserId,
  onClose,
  onEdit,
  onChanged,
}: {
  inquiry: Inquiry;
  branchId: string;
  canManage: boolean;
  currentUserId: string;
  onClose: () => void;
  onEdit: () => void;
  onChanged: () => void | Promise<void>;
}) {
  const utils = trpc.useUtils();
  const update = trpc.admission.updateInquiry.useMutation();
  const assign = trpc.admission.assignInquiry.useMutation();
  const reject = trpc.admission.rejectInquiry.useMutation();
  const [convertOpen, setConvertOpen] = React.useState(false);
  const [rejectOpen, setRejectOpen] = React.useState(false);
  const [rejectReason, setRejectReason] = React.useState("");

  async function changeStatus(status: InquiryStatus) {
    try {
      await update.mutateAsync({ id: inquiry.id, status });
      toast.success("Status updated.");
      await onChanged();
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Update failed");
    }
  }

  async function assignToMe() {
    try {
      await assign.mutateAsync({ id: inquiry.id, userId: currentUserId });
      toast.success("Assigned to you.");
      await utils.admission.listInquiries.invalidate({ branchId });
      await onChanged();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Assignment failed");
    }
  }

  async function handleReject() {
    if (!rejectReason.trim()) {
      toast.error("Reason is required.");
      return;
    }
    try {
      await reject.mutateAsync({
        id: inquiry.id,
        reason: rejectReason.trim(),
      });
      toast.success("Inquiry rejected.");
      setRejectOpen(false);
      setRejectReason("");
      await utils.admission.listInquiries.invalidate({ branchId });
      await onChanged();
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Reject failed");
    }
  }

  const canConvert =
    inquiry.status !== "admitted" &&
    inquiry.status !== "rejected" &&
    inquiry.status !== "withdrew";
  const canReject =
    inquiry.status !== "rejected" &&
    inquiry.status !== "withdrew" &&
    inquiry.status !== "admitted";

  return (
    <>
      <Dialog open onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {inquiry.studentFirstName} {inquiry.studentLastName}
            </DialogTitle>
            <DialogDescription>
              Inquiry details and status timeline.
            </DialogDescription>
          </DialogHeader>

          <div className="grid max-h-[60vh] gap-4 overflow-y-auto pr-1">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={inquiry.status} />
              <span className="text-xs text-muted-foreground">
                Source: {SOURCE_LABELS[inquiry.inquirySource]}
              </span>
              <span className="text-xs text-muted-foreground">
                Logged{" "}
                {format(new Date(inquiry.createdAt as string), "PP")}
              </span>
            </div>

            <DetailSection title="Student">
              <DetailRow
                label="DOB"
                value={
                  inquiry.studentDateOfBirth
                    ? format(
                        new Date(inquiry.studentDateOfBirth as string),
                        "PP",
                      )
                    : "—"
                }
              />
              <DetailRow
                label="Intended class"
                value={inquiry.intendedClassId ?? "—"}
              />
              <DetailRow
                label="Previous school"
                value={inquiry.previousSchool ?? "—"}
              />
            </DetailSection>

            <DetailSection title="Parent contact">
              <DetailRow
                label="Name"
                value={inquiry.parentName}
              />
              <DetailRow
                label="Phone"
                value={
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="size-3.5 text-tertiary-foreground" />
                    {inquiry.parentPhone}
                  </span>
                }
              />
              {inquiry.parentEmail && (
                <DetailRow
                  label="Email"
                  value={
                    <span className="inline-flex items-center gap-1.5">
                      <Mail className="size-3.5 text-tertiary-foreground" />
                      {inquiry.parentEmail}
                    </span>
                  }
                />
              )}
              {inquiry.parentCnic && (
                <DetailRow
                  label="CNIC"
                  value={
                    <span className="inline-flex items-center gap-1.5 font-mono text-[12px]">
                      <IdCard className="size-3.5 text-tertiary-foreground" />
                      {inquiry.parentCnic}
                    </span>
                  }
                />
              )}
              <DetailRow label="Address" value={inquiry.address ?? "—"} />
            </DetailSection>

            <DetailSection title="Inquiry details">
              {inquiry.referredBy && (
                <DetailRow
                  label="Referred by"
                  value={inquiry.referredBy}
                />
              )}
              {inquiry.notes && (
                <DetailRow
                  label="Notes"
                  value={
                    <span className="whitespace-pre-line">{inquiry.notes}</span>
                  }
                />
              )}
              {inquiry.nextFollowupDate && (
                <DetailRow
                  label="Next follow-up"
                  value={format(
                    new Date(inquiry.nextFollowupDate as string),
                    "PP",
                  )}
                />
              )}
            </DetailSection>
          </div>

          <DialogFooter className="-mx-4 -mb-4 flex-wrap px-4 py-3">
            {canManage && (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onEdit}
                >
                  <Edit className="size-4" /> Edit
                </Button>
                {STATUS_TRANSITIONS[inquiry.status][0] && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      changeStatus(STATUS_TRANSITIONS[inquiry.status][0].to)
                    }
                    disabled={update.isPending}
                  >
                    {update.isPending && (
                      <Loader2 className="size-4 animate-spin" />
                    )}
                    <ArrowRight className="size-4" />
                    {STATUS_TRANSITIONS[inquiry.status][0].label}
                  </Button>
                )}
                {inquiry.assignedToUserId !== currentUserId && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={assignToMe}
                    disabled={assign.isPending}
                  >
                    {assign.isPending && (
                      <Loader2 className="size-4 animate-spin" />
                    )}
                    <UserCheck className="size-4" />
                    Assign to me
                  </Button>
                )}
                {canReject && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setRejectOpen(true)}
                  >
                    <UserX className="size-4" /> Reject
                  </Button>
                )}
                {canConvert && (
                  <Button
                    variant="action"
                    size="sm"
                    onClick={() => setConvertOpen(true)}
                  >
                    <UserCheck className="size-4" /> Convert to student
                  </Button>
                )}
              </>
            )}
            <Button variant="ghost" size="sm" onClick={onClose}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {convertOpen && (
        <InquiryConvertDialog
          open={convertOpen}
          onOpenChange={setConvertOpen}
          initial={{
            inquiryId: inquiry.id,
            branchId,
            studentFirstName: inquiry.studentFirstName,
            studentLastName: inquiry.studentLastName,
            studentDateOfBirth: inquiry.studentDateOfBirth,
            intendedClassId: inquiry.intendedClassId,
          }}
          onConverted={onClose}
        />
      )}

      <AlertDialog
        open={rejectOpen}
        onOpenChange={(o) => {
          if (!o) {
            setRejectOpen(false);
            setRejectReason("");
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reject this inquiry?</AlertDialogTitle>
            <AlertDialogDescription>
              The inquiry stays in the database with a rejected status. The
              reason is appended to its notes.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <textarea
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            rows={3}
            placeholder="Reason for rejection (e.g. failed entrance test)"
            className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
          />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={reject.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-danger text-white hover:bg-danger-fg"
              disabled={reject.isPending || !rejectReason.trim()}
              onClick={handleReject}
            >
              {reject.isPending && <Loader2 className="size-4 animate-spin" />}
              Reject
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function DetailSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border-soft bg-card">
      <header className="border-b border-border-soft px-4 py-2.5">
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      </header>
      <div className="grid gap-2 px-4 py-3 text-sm">{children}</div>
    </section>
  );
}

function DetailRow({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-[120px_1fr] gap-3">
      <span className="text-xs uppercase tracking-[0.1em] text-muted-foreground">
        {label}
      </span>
      <span className="text-foreground">{value || "—"}</span>
    </div>
  );
}
