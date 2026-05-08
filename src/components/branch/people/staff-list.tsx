// Staff list with search, type / status filters, pagination. URL-driven so
// deep-links and back/forward preserve state. The page already vetted
// view_students; the buttons gated on manage_team are passed `canManage`.
"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { motion } from "framer-motion";
import {
  Plus,
  MoreVertical,
  X,
  Search,
  Briefcase,
  Loader2,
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
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { StaffStatusDialog } from "./staff-status-dialog";

const PAGE_SIZE = 50;

export type EmploymentStatus =
  | "active"
  | "on_leave"
  | "resigned"
  | "terminated";

const TYPE_OPTIONS = [
  { value: "all", label: "All types" },
  { value: "teaching", label: "Teaching" },
  { value: "non_teaching", label: "Non-teaching" },
] as const;

const STATUS_OPTIONS: { value: EmploymentStatus | "all"; label: string }[] = [
  { value: "all", label: "All statuses" },
  { value: "active", label: "Active" },
  { value: "on_leave", label: "On leave" },
  { value: "resigned", label: "Resigned" },
  { value: "terminated", label: "Terminated" },
];

const STATUS_PILL: Record<
  EmploymentStatus,
  { label: string; className: string }
> = {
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

export function StaffList({
  branchId,
  canManage,
}: {
  branchId: string;
  canManage: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const params = useSearchParams();

  const typeFilter = (params.get("type") ?? "all") as
    | "all"
    | "teaching"
    | "non_teaching";
  const statusFilter = (params.get("status") ?? "all") as
    | EmploymentStatus
    | "all";
  const search = params.get("q") ?? "";
  const page = Math.max(1, Number(params.get("page") ?? 1));

  const [searchInput, setSearchInput] = React.useState(search);
  React.useEffect(() => {
    setSearchInput(search);
  }, [search]);
  React.useEffect(() => {
    if (searchInput === search) return;
    const t = setTimeout(() => {
      const next = new URLSearchParams(params.toString());
      if (searchInput.trim()) next.set("q", searchInput.trim());
      else next.delete("q");
      next.delete("page");
      router.replace(`${pathname}?${next.toString()}`, { scroll: false });
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  function setParam(key: string, value: string | null) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== "page") next.delete("page");
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  }

  function clearFilters() {
    setSearchInput("");
    router.replace(pathname, { scroll: false });
  }

  const anyFilterActive =
    !!search || statusFilter !== "all" || typeFilter !== "all";

  const isTeaching =
    typeFilter === "teaching"
      ? true
      : typeFilter === "non_teaching"
        ? false
        : undefined;

  const staffQuery = trpc.staff.list.useQuery({
    branchId,
    isTeaching,
    employmentStatus: statusFilter === "all" ? undefined : statusFilter,
    search: search || undefined,
  });

  const allRows = staffQuery.data ?? [];
  const total = allRows.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pageRows = allRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const [statusDialog, setStatusDialog] = React.useState<{
    id: string;
    name: string;
    current: EmploymentStatus;
  } | null>(null);

  return (
    <>
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            Staff
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {staffQuery.isLoading
              ? "Loading…"
              : `${total} staff member${total === 1 ? "" : "s"} in this branch`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="ghost">
            <Link href={`/b/${branchId}/staff/archive`}>View archive</Link>
          </Button>
          {canManage && (
            <Button asChild variant="action">
              <Link href={`/b/${branchId}/staff/new`}>
                <Plus className="size-4" /> Add staff
              </Link>
            </Button>
          )}
        </div>
      </header>

      <section className="mt-5 grid gap-2.5 rounded-xl border border-border-soft bg-card p-3 sm:grid-cols-[minmax(200px,1fr)_repeat(2,minmax(140px,180px))_auto]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-tertiary-foreground" />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search name, ID, designation"
            className="pl-9"
            aria-label="Search staff"
          />
        </div>
        <FilterSelect
          value={typeFilter}
          onChange={(v) => setParam("type", v === "all" ? null : v)}
          options={TYPE_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
        />
        <FilterSelect
          value={statusFilter}
          onChange={(v) => setParam("status", v === "all" ? null : v)}
          options={STATUS_OPTIONS.map((o) => ({
            value: o.value,
            label: o.label,
          }))}
        />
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
        {staffQuery.isLoading ? (
          <div className="grid gap-2">
            <Skeleton className="h-12 rounded-lg" />
            <Skeleton className="h-12 rounded-lg" />
            <Skeleton className="h-12 rounded-lg" />
          </div>
        ) : pageRows.length === 0 ? (
          <EmptyState
            branchId={branchId}
            canManage={canManage}
            hasFilters={anyFilterActive}
          />
        ) : (
          <>
            <div className="hidden overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)] md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12" aria-label="Photo" />
                    <TableHead>Name</TableHead>
                    <TableHead>Staff ID</TableHead>
                    <TableHead>Designation</TableHead>
                    <TableHead>Department</TableHead>
                    <TableHead>Phone</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-9" aria-label="Actions" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pageRows.map((r, i) => {
                    const s = r.staff;
                    return (
                      <motion.tr
                        key={s.id}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.22,
                          delay: i * 0.02,
                          ease: [0.16, 1, 0.3, 1],
                        }}
                        className="border-b border-border-soft transition-colors hover:bg-primary-50/40"
                      >
                        <TableCell>
                          <Avatar
                            first={s.firstName}
                            last={s.lastName}
                            url={s.photoUrl}
                          />
                        </TableCell>
                        <TableCell>
                          <Link
                            href={`/b/${branchId}/staff/${s.id}`}
                            className="font-medium text-foreground hover:text-primary-700 hover:underline"
                          >
                            {s.firstName} {s.lastName}
                          </Link>
                        </TableCell>
                        <TableCell>
                          <span className="rounded bg-background-subtle px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                            {s.staffIdNumber}
                          </span>
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {s.designation}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {s.department ?? "—"}
                        </TableCell>
                        <TableCell className="text-muted-foreground tabular-nums">
                          {s.phonePrimary}
                        </TableCell>
                        <TableCell>
                          <TypeChip teaching={s.isTeaching} />
                        </TableCell>
                        <TableCell>
                          <StatusPill status={s.employmentStatus} />
                        </TableCell>
                        <TableCell className="px-2">
                          <RowActions
                            branchId={branchId}
                            staffId={s.id}
                            staffName={`${s.firstName} ${s.lastName}`}
                            currentStatus={s.employmentStatus}
                            canManage={canManage}
                            onChangeStatus={() =>
                              setStatusDialog({
                                id: s.id,
                                name: `${s.firstName} ${s.lastName}`,
                                current: s.employmentStatus,
                              })
                            }
                          />
                        </TableCell>
                      </motion.tr>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            {/* Mobile cards */}
            <div className="grid gap-2 md:hidden">
              {pageRows.map((r) => {
                const s = r.staff;
                return (
                  <Link
                    key={s.id}
                    href={`/b/${branchId}/staff/${s.id}`}
                    className="flex items-center gap-3 rounded-xl border border-border-soft bg-card p-3 shadow-[0_1px_0_rgba(20,26,16,0.03)] transition-colors"
                  >
                    <Avatar
                      first={s.firstName}
                      last={s.lastName}
                      url={s.photoUrl}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-foreground">
                        {s.firstName} {s.lastName}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {s.designation}
                        {s.department ? ` · ${s.department}` : ""}
                      </p>
                    </div>
                    <StatusPill status={s.employmentStatus} />
                  </Link>
                );
              })}
            </div>

            {totalPages > 1 && (
              <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  Showing {(page - 1) * PAGE_SIZE + 1}–
                  {Math.min(page * PAGE_SIZE, total)} of {total}
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() =>
                      setParam("page", page - 1 <= 1 ? null : String(page - 1))
                    }
                  >
                    Previous
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setParam("page", String(page + 1))}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {statusDialog && (
        <StaffStatusDialog
          open={!!statusDialog}
          onOpenChange={(o) => !o && setStatusDialog(null)}
          staffId={statusDialog.id}
          staffName={statusDialog.name}
          currentStatus={statusDialog.current}
        />
      )}
    </>
  );
}

function StatusPill({ status }: { status: EmploymentStatus }) {
  const meta = STATUS_PILL[status];
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center rounded-full px-2 text-[11px] font-medium ring-1 ring-inset",
        meta.className,
      )}
    >
      {meta.label}
    </span>
  );
}

function TypeChip({ teaching }: { teaching: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center rounded-full px-2 text-[11px] font-medium ring-1 ring-inset",
        teaching
          ? "bg-primary-100 text-primary-700 ring-primary-200"
          : "bg-accent/15 text-foreground ring-accent/30",
      )}
    >
      {teaching ? "Teaching" : "Non-teaching"}
    </span>
  );
}

function Avatar({
  first,
  last,
  url,
}: {
  first: string;
  last: string;
  url: string | null;
}) {
  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt=""
        className="size-8 rounded-full object-cover ring-1 ring-border-soft"
      />
    );
  }
  return (
    <div className="grid size-8 shrink-0 place-items-center rounded-full bg-primary-100 text-[11px] font-semibold text-primary-700 ring-1 ring-border-soft">
      {initialsOf(first, last)}
    </div>
  );
}

function FilterSelect({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

function RowActions({
  branchId,
  staffId,
  staffName,
  canManage,
  onChangeStatus,
}: {
  branchId: string;
  staffId: string;
  staffName: string;
  currentStatus: EmploymentStatus;
  canManage: boolean;
  onChangeStatus: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Actions for ${staffName}`}
          onClick={(e) => e.stopPropagation()}
        >
          <MoreVertical className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        <DropdownMenuItem asChild>
          <Link href={`/b/${branchId}/staff/${staffId}`}>
            View profile
          </Link>
        </DropdownMenuItem>
        {canManage && (
          <DropdownMenuItem asChild>
            <Link href={`/b/${branchId}/staff/${staffId}?edit=1`}>
              Edit
            </Link>
          </DropdownMenuItem>
        )}
        {canManage && (
          <DropdownMenuItem onSelect={onChangeStatus}>
            Change status
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function EmptyState({
  branchId,
  canManage,
  hasFilters,
}: {
  branchId: string;
  canManage: boolean;
  hasFilters: boolean;
}) {
  if (hasFilters) {
    return (
      <div className="rounded-2xl border border-dashed border-border-soft bg-card px-6 py-10 text-center">
        <Briefcase className="mx-auto size-7 text-tertiary-foreground" />
        <h3 className="mt-3 text-base font-semibold text-foreground">
          No staff match these filters.
        </h3>
        <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
          Try clearing one or two filters and searching again.
        </p>
      </div>
    );
  }
  return (
    <div className="rounded-2xl border border-dashed border-border-soft bg-card px-6 py-14 text-center">
      <Briefcase className="mx-auto size-8 text-tertiary-foreground" />
      <h3 className="mt-3 text-base font-semibold text-foreground">
        No staff yet
      </h3>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
        Add your first teacher or admin to start.
      </p>
      {canManage && (
        <div className="mt-4">
          <Button asChild variant="action">
            <Link href={`/b/${branchId}/staff/new`}>
              <Plus className="size-4" /> Add staff
            </Link>
          </Button>
        </div>
      )}
    </div>
  );
}
