// Student list with search, filter, pagination, bulk-select. URL-driven
// so deep-links and back/forward preserve state. Mounted by the
// /people/students server page; the page already vetted view_students,
// the buttons that gate-on manage_students are passed `canManage`.
"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  Plus,
  Upload,
  MoreVertical,
  X,
  Search,
  Users,
  ChevronLeft,
  ChevronRight,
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
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { StudentWithdrawDialog } from "./student-withdraw-dialog";

const PAGE_SIZE = 50;

export type StudentStatus =
  | "enrolled"
  | "withdrawn"
  | "transferred_out"
  | "inactive"
  | "passed_out";

const STATUS_OPTIONS: { value: StudentStatus | "all"; label: string }[] = [
  { value: "all", label: "All statuses" },
  { value: "enrolled", label: "Enrolled" },
  { value: "withdrawn", label: "Withdrawn" },
  { value: "transferred_out", label: "Transferred" },
  { value: "inactive", label: "Inactive" },
  { value: "passed_out", label: "Passed out" },
];

const STATUS_PILL: Record<StudentStatus, { label: string; className: string }> =
  {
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

function initialsOf(first: string, last: string): string {
  const f = first.trim()[0]?.toUpperCase() ?? "";
  const l = last.trim()[0]?.toUpperCase() ?? "";
  return `${f}${l}` || "?";
}

export function StudentList({
  branchId,
  canManage,
}: {
  branchId: string;
  canManage: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const params = useSearchParams();

  // URL-driven filter state. We keep a local `searchInput` for debouncing
  // and reflect it back into the URL after a 300ms idle.
  const classId = params.get("class") ?? "";
  const sectionId = params.get("section") ?? "";
  const statusFilter = (params.get("status") ?? "all") as StudentStatus | "all";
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
    !!classId || !!sectionId || !!search || statusFilter !== "all";

  const classesQuery = trpc.class.listForBranch.useQuery({ branchId });
  const studentsQuery = trpc.student.list.useQuery({
    branchId,
    classId: classId || undefined,
    sectionId: sectionId || undefined,
    status: statusFilter === "all" ? undefined : statusFilter,
    search: search || undefined,
    limit: PAGE_SIZE,
    offset: (page - 1) * PAGE_SIZE,
  });
  const utils = trpc.useUtils();

  const allClasses = classesQuery.data ?? [];
  const selectedClass = allClasses.find((c) => c.id === classId) ?? null;
  const sections = selectedClass?.sections ?? [];

  // Bulk-select state. We hold a Set of student IDs. Reset whenever the
  // filter/page changes — selecting across pages is intentionally not
  // supported in this prompt.
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  React.useEffect(() => {
    setSelected(new Set());
  }, [classId, sectionId, statusFilter, search, page]);

  const rows = studentsQuery.data?.rows ?? [];
  const total = studentsQuery.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const allOnPageSelected =
    rows.length > 0 && rows.every((r) => selected.has(r.student.id));

  function toggleAllOnPage() {
    if (allOnPageSelected) {
      const next = new Set(selected);
      for (const r of rows) next.delete(r.student.id);
      setSelected(next);
    } else {
      const next = new Set(selected);
      for (const r of rows) next.add(r.student.id);
      setSelected(next);
    }
  }

  function toggleOne(id: string) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  }

  // Withdraw dialog state — single-student withdraw via the row menu.
  const [withdrawing, setWithdrawing] = React.useState<{
    id: string;
    name: string;
  } | null>(null);
  const [bulkWithdrawConfirmOpen, setBulkWithdrawConfirmOpen] =
    React.useState(false);
  const [stubModal, setStubModal] = React.useState<{
    title: string;
    body: string;
  } | null>(null);

  const bulkWithdrawMutation = trpc.student.withdraw.useMutation();
  async function handleBulkWithdraw() {
    if (selected.size === 0) return;
    let ok = 0;
    let failed = 0;
    for (const id of selected) {
      try {
        await bulkWithdrawMutation.mutateAsync({
          id,
          reason: "Bulk withdrawal from list view",
          withdrawalDate: new Date(),
        });
        ok += 1;
      } catch {
        failed += 1;
      }
    }
    setBulkWithdrawConfirmOpen(false);
    setSelected(new Set());
    await utils.student.list.invalidate();
    if (failed === 0) toast.success(`${ok} student${ok === 1 ? "" : "s"} withdrawn.`);
    else toast.error(`${ok} withdrawn, ${failed} failed.`);
  }

  return (
    <>
      {/* Header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            Students
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {studentsQuery.isLoading
              ? "Loading…"
              : `${total} student${total === 1 ? "" : "s"} in this branch`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="ghost">
            <Link href={`/b/${branchId}/students/archive`}>
              View archive
            </Link>
          </Button>
          {canManage && (
            <Button asChild variant="ghost">
              <Link href={`/b/${branchId}/students/import`}>
                <Upload className="size-4" /> Import CSV
              </Link>
            </Button>
          )}
          {canManage && (
            <Button asChild variant="action">
              <Link href={`/b/${branchId}/students/new`}>
                <Plus className="size-4" /> Add student
              </Link>
            </Button>
          )}
        </div>
      </header>

      {/* Filters bar — sticky-ish; we don't actually pin it, the table
          scrolls inside the page below. */}
      <section className="mt-5 grid gap-2.5 rounded-xl border border-border-soft bg-card p-3 sm:grid-cols-[minmax(200px,1fr)_repeat(3,minmax(140px,180px))_auto]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-tertiary-foreground" />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search name or GR number"
            className="pl-9"
            aria-label="Search students"
          />
        </div>
        <FilterSelect
          value={classId}
          onChange={(v) => {
            setParam("class", v || null);
            setParam("section", null);
          }}
          options={[
            { value: "", label: "All classes" },
            ...allClasses.map((c) => ({ value: c.id, label: c.name })),
          ]}
        />
        <FilterSelect
          value={sectionId}
          onChange={(v) => setParam("section", v || null)}
          disabled={!classId}
          options={[
            { value: "", label: classId ? "All sections" : "Pick class first" },
            ...sections.map((s) => ({ value: s.id, label: s.name })),
          ]}
        />
        <FilterSelect
          value={statusFilter}
          onChange={(v) =>
            setParam("status", v === "all" ? null : (v as string))
          }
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

      {/* Body */}
      <div className="mt-5">
        {studentsQuery.isLoading ? (
          <div className="grid gap-2">
            <Skeleton className="h-12 rounded-lg" />
            <Skeleton className="h-12 rounded-lg" />
            <Skeleton className="h-12 rounded-lg" />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState branchId={branchId} canManage={canManage} hasFilters={anyFilterActive} />
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)] md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-9 px-3">
                      <input
                        type="checkbox"
                        aria-label="Select all on this page"
                        checked={allOnPageSelected}
                        onChange={toggleAllOnPage}
                        className="size-4 rounded border-input accent-primary-600"
                      />
                    </TableHead>
                    <TableHead className="w-12" aria-label="Photo" />
                    <TableHead>Name</TableHead>
                    <TableHead>GR</TableHead>
                    <TableHead>Class</TableHead>
                    <TableHead>Roll</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-9" aria-label="Actions" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r, i) => {
                    const s = r.student;
                    const isSelected = selected.has(s.id);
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
                        data-state={isSelected ? "selected" : undefined}
                        className="border-b border-border-soft transition-colors hover:bg-primary-50/40 data-[state=selected]:bg-primary-50"
                      >
                        <TableCell className="px-3">
                          <input
                            type="checkbox"
                            aria-label={`Select ${s.firstName} ${s.lastName}`}
                            checked={isSelected}
                            onChange={() => toggleOne(s.id)}
                            onClick={(e) => e.stopPropagation()}
                            className="size-4 rounded border-input accent-primary-600"
                          />
                        </TableCell>
                        <TableCell>
                          <Avatar
                            first={s.firstName}
                            last={s.lastName}
                            url={s.photoUrl}
                          />
                        </TableCell>
                        <TableCell>
                          <Link
                            href={`/b/${branchId}/students/${s.id}`}
                            className="font-medium text-foreground hover:text-primary-700 hover:underline"
                          >
                            {s.firstName} {s.lastName}
                          </Link>
                        </TableCell>
                        <TableCell>
                          <span className="rounded bg-background-subtle px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                            {s.grNumber}
                          </span>
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {r.class?.name && r.section?.name
                            ? `${r.class.name} · ${r.section.name}`
                            : "—"}
                        </TableCell>
                        <TableCell className="text-muted-foreground tabular-nums">
                          {s.rollNumber ?? "—"}
                        </TableCell>
                        <TableCell>
                          <StatusPill status={s.admissionStatus} />
                        </TableCell>
                        <TableCell className="px-2">
                          <RowActions
                            branchId={branchId}
                            studentId={s.id}
                            studentName={`${s.firstName} ${s.lastName}`}
                            canManage={canManage}
                            onWithdraw={() =>
                              setWithdrawing({
                                id: s.id,
                                name: `${s.firstName} ${s.lastName}`,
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

            {/* Mobile card list */}
            <div className="grid gap-2 md:hidden">
              {rows.map((r) => {
                const s = r.student;
                const isSelected = selected.has(s.id);
                return (
                  <Link
                    key={s.id}
                    href={`/b/${branchId}/students/${s.id}`}
                    className={cn(
                      "flex items-center gap-3 rounded-xl border border-border-soft bg-card p-3 shadow-[0_1px_0_rgba(20,26,16,0.03)] transition-colors",
                      isSelected && "border-primary-300 bg-primary-50/40",
                    )}
                  >
                    <input
                      type="checkbox"
                      aria-label={`Select ${s.firstName} ${s.lastName}`}
                      checked={isSelected}
                      onChange={(e) => {
                        e.stopPropagation();
                        toggleOne(s.id);
                      }}
                      onClick={(e) => e.stopPropagation()}
                      className="size-4 rounded border-input accent-primary-600"
                    />
                    <Avatar first={s.firstName} last={s.lastName} url={s.photoUrl} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-foreground">
                        {s.firstName} {s.lastName}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {r.class?.name ? `${r.class.name} · ${r.section?.name ?? "—"}` : s.grNumber}
                      </p>
                    </div>
                    <StatusPill status={s.admissionStatus} />
                  </Link>
                );
              })}
            </div>

            {/* Pagination */}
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
                  <ChevronLeft className="size-4" /> Previous
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setParam("page", String(page + 1))}
                >
                  Next <ChevronRight className="size-4" />
                </Button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Bulk action bar — sticky bottom */}
      {selected.size > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-x-3 bottom-3 z-30 mx-auto flex max-w-3xl flex-wrap items-center gap-2 rounded-xl border border-border-soft bg-card px-4 py-3 shadow-lg ring-1 ring-foreground/5"
        >
          <span className="text-sm font-medium text-foreground">
            {selected.size} selected
          </span>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                setStubModal({
                  title: "Promote to next class",
                  body: "Year-end promotion is available at academic year rollover. Coming in 8d.",
                })
              }
            >
              Promote
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                setStubModal({
                  title: "Transfer to branch",
                  body: "Bulk transfer between branches is coming in 8d. Use the per-student transfer for now.",
                })
              }
            >
              Transfer
            </Button>
            {canManage && (
              <Button
                variant="destructive"
                size="sm"
                onClick={() => setBulkWithdrawConfirmOpen(true)}
              >
                Withdraw
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
              <X className="size-4" /> Cancel
            </Button>
          </div>
        </motion.div>
      )}

      {/* Stubs */}
      <AlertDialog
        open={!!stubModal}
        onOpenChange={(o) => !o && setStubModal(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{stubModal?.title}</AlertDialogTitle>
            <AlertDialogDescription>{stubModal?.body}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setStubModal(null)}>OK</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Bulk withdraw confirm */}
      <AlertDialog
        open={bulkWithdrawConfirmOpen}
        onOpenChange={setBulkWithdrawConfirmOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Withdraw {selected.size} student{selected.size === 1 ? "" : "s"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This sets each student&apos;s status to <span className="font-medium">withdrawn</span>{" "}
              with today&apos;s date and a generic reason. You can edit the reason on
              each student&apos;s profile afterwards.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={bulkWithdrawMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-danger text-white hover:bg-danger-fg"
              onClick={handleBulkWithdraw}
              disabled={bulkWithdrawMutation.isPending}
            >
              {bulkWithdrawMutation.isPending && (
                <Loader2 className="size-4 animate-spin" />
              )}
              Withdraw
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Single-student withdraw — opens from row menu */}
      {withdrawing && (
        <StudentWithdrawDialog
          open={!!withdrawing}
          onOpenChange={(o) => !o && setWithdrawing(null)}
          studentId={withdrawing.id}
          studentName={withdrawing.name}
          onSaved={async () => {
            await utils.student.list.invalidate();
          }}
        />
      )}
    </>
  );
}

function StatusPill({ status }: { status: StudentStatus }) {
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
    // Photo URLs come from /api/upload/student-photo — rendered as plain
    // <img> because it's a small, owner-uploaded asset, not part of
    // the optimised marketing surface.
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt=""
        className="size-10 rounded-full object-cover ring-1 ring-border-soft"
      />
    );
  }
  return (
    <div className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-100 text-xs font-semibold text-primary-700 ring-1 ring-border-soft">
      {initialsOf(first, last)}
    </div>
  );
}

function FilterSelect({
  value,
  onChange,
  options,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  disabled?: boolean;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:bg-background-subtle disabled:opacity-50"
    >
      {options.map((o) => (
        <option key={o.value || "_"} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

function RowActions({
  branchId,
  studentId,
  studentName,
  canManage,
  onWithdraw,
}: {
  branchId: string;
  studentId: string;
  studentName: string;
  canManage: boolean;
  onWithdraw: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Actions for ${studentName}`}
          onClick={(e) => e.stopPropagation()}
        >
          <MoreVertical className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        <DropdownMenuItem asChild>
          <Link href={`/b/${branchId}/students/${studentId}`}>
            View profile
          </Link>
        </DropdownMenuItem>
        {canManage && (
          <DropdownMenuItem asChild>
            <Link href={`/b/${branchId}/students/${studentId}?edit=1`}>
              Edit
            </Link>
          </DropdownMenuItem>
        )}
        {canManage && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onWithdraw}>
              Withdraw
            </DropdownMenuItem>
          </>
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
        <Users className="mx-auto size-7 text-tertiary-foreground" />
        <h3 className="mt-3 text-base font-semibold text-foreground">
          No students match these filters.
        </h3>
        <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
          Try clearing one or two filters and searching again.
        </p>
      </div>
    );
  }
  return (
    <div className="rounded-2xl border border-dashed border-border-soft bg-card px-6 py-14 text-center">
      <Users className="mx-auto size-8 text-tertiary-foreground" />
      <h3 className="mt-3 text-base font-semibold text-foreground">
        No students yet
      </h3>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
        Add students one at a time, or import them all at once from a CSV.
      </p>
      {canManage && (
        <div className="mt-4 flex flex-col items-center justify-center gap-2 sm:flex-row">
          <Button asChild variant="action">
            <Link href={`/b/${branchId}/students/new`}>
              <Plus className="size-4" /> Add student
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={`/b/${branchId}/students/import`}>
              <Upload className="size-4" /> Import CSV
            </Link>
          </Button>
        </div>
      )}
    </div>
  );
}
