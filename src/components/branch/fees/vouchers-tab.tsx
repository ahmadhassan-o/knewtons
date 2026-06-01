// Vouchers tab — list with filters + generate button. Each row links
// through to the voucher detail page.
"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { format } from "date-fns";
import {
  Plus,
  Search,
  X,
  ChevronLeft,
  ChevronRight,
  MoreVertical,
  Printer,
  Receipt,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { formatPKR } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SetupGate } from "@/components/branch/common/setup-gate";
import { Wallet } from "lucide-react";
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
import { VoucherGenerationDialog } from "./voucher-generation-dialog";

type VoucherStatus =
  | "draft"
  | "issued"
  | "paid"
  | "partially_paid"
  | "overdue"
  | "cancelled";

// Pseudo-status used only on the URL for the unpaid-only quick view.
// Server-side we expand this to a status IN (issued, partially_paid,
// overdue) clause via voucher.list's `statuses` array.
const UNPAID_BUCKET = "unpaid";

const PAGE_SIZE = 50;

const STATUS_PILL: Record<VoucherStatus, { label: string; className: string }> = {
  draft: {
    label: "Draft",
    className: "bg-background-subtle text-muted-foreground ring-border-soft",
  },
  issued: {
    label: "Issued",
    className: "bg-info-bg text-info-fg ring-info/20",
  },
  paid: {
    label: "Paid",
    className: "bg-success-bg text-success-fg ring-success/20",
  },
  partially_paid: {
    label: "Partial",
    className: "bg-warning-bg text-warning-fg ring-warning/20",
  },
  overdue: {
    label: "Overdue",
    className: "bg-danger-bg text-danger-fg ring-danger/20",
  },
  cancelled: {
    label: "Cancelled",
    className: "bg-background-subtle text-muted-foreground ring-border-soft",
  },
};

type StatusFilter = VoucherStatus | "all" | typeof UNPAID_BUCKET;

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "All statuses" },
  { value: UNPAID_BUCKET, label: "Unpaid only" },
  { value: "draft", label: "Draft" },
  { value: "issued", label: "Issued" },
  { value: "paid", label: "Paid" },
  { value: "partially_paid", label: "Partially paid" },
  { value: "overdue", label: "Overdue" },
  { value: "cancelled", label: "Cancelled" },
];

function recentCycles(): { value: string; label: string }[] {
  // Last 6 months including current.
  const out: { value: string; label: string }[] = [];
  const now = new Date();
  for (let i = 0; i < 6; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    out.push({
      value: `${yyyy}-${mm}`,
      label: format(d, "MMMM yyyy"),
    });
  }
  return out;
}

export function VouchersTab({
  branchId,
  canManage,
}: {
  branchId: string;
  canManage: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const params = useSearchParams();

  // School branches default to the "unpaid only" view because the
  // operational question they answer is "who hasn't paid yet?".
  // Colleges show all vouchers because installment plans need the
  // parent voucher visible regardless of status.
  const branchQuery = trpc.branch.get.useQuery({ id: branchId });
  const branchType = branchQuery.data?.type ?? "school";
  const defaultStatus: StatusFilter =
    branchType === "school" ? UNPAID_BUCKET : "all";

  const rawStatus = params.get("status");
  const status: StatusFilter = (rawStatus ?? defaultStatus) as StatusFilter;
  const cycle = params.get("cycle") ?? "";
  const classId = params.get("class") ?? "";
  const sectionId = params.get("section") ?? "";
  const search = params.get("q") ?? "";
  const page = Math.max(1, Number(params.get("page") ?? 1));

  const [searchInput, setSearchInput] = React.useState(search);
  React.useEffect(() => setSearchInput(search), [search]);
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
    const next = new URLSearchParams();
    next.set("tab", "vouchers");
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  }

  const classesQuery = trpc.class.listForBranch.useQuery({ branchId });
  const allClasses = classesQuery.data ?? [];
  const selectedClass = allClasses.find((c) => c.id === classId);
  const sections = selectedClass?.sections ?? [];

  // Setup gate: voucher list + Generate flow are useless without at
  // least one fee structure on the books. Reuse the same procedure the
  // Setup tab queries — no parallel check.
  const feeStructureQuery = trpc.feeStructure.listForBranch.useQuery({ branchId });
  const feeStructuresLoaded = !feeStructureQuery.isLoading;
  const hasFeeStructure = (feeStructureQuery.data?.rows.length ?? 0) > 0;

  // The "unpaid only" pseudo-status maps to issued + partially_paid +
  // overdue at the API boundary; everything else passes through as a
  // single status value (or undefined for "all").
  const unpaidStatuses: VoucherStatus[] = [
    "issued",
    "partially_paid",
    "overdue",
  ];
  const listQuery = trpc.voucher.list.useQuery({
    branchId,
    status:
      status === "all" || status === UNPAID_BUCKET
        ? undefined
        : (status as VoucherStatus),
    statuses: status === UNPAID_BUCKET ? unpaidStatuses : undefined,
    cycle: cycle || undefined,
    classId: classId || undefined,
    sectionId: sectionId || undefined,
    search: search || undefined,
    limit: PAGE_SIZE,
    offset: (page - 1) * PAGE_SIZE,
  });

  const cycles = React.useMemo(() => recentCycles(), []);

  const total = listQuery.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const rows = listQuery.data?.rows ?? [];

  const [generateOpen, setGenerateOpen] = React.useState(false);

  const anyFilterActive =
    status !== defaultStatus ||
    !!cycle ||
    !!classId ||
    !!sectionId ||
    !!search;

  if (feeStructuresLoaded && !hasFeeStructure) {
    return (
      <SetupGate
        icon={<Wallet className="size-7" />}
        title="Set up a fee structure first"
        description="Vouchers are generated from the per-class fee structure (tuition, transport, exam fees, etc). Define at least one fee category and structure before issuing vouchers."
        primaryCta={{
          label: "Set up fees",
          href: `/b/${branchId}/fees?tab=setup`,
        }}
      />
    );
  }

  return (
    <>
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            Vouchers
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {listQuery.isLoading
              ? "Loading…"
              : `${total} voucher${total === 1 ? "" : "s"}`}
          </p>
        </div>
        {canManage && (
          <Button variant="action" onClick={() => setGenerateOpen(true)}>
            <Plus className="size-4" /> Generate vouchers
          </Button>
        )}
      </header>

      <section className="mt-5 grid gap-2.5 rounded-xl border border-border-soft bg-card p-3 sm:grid-cols-[minmax(200px,1fr)_repeat(4,minmax(120px,160px))_auto]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-tertiary-foreground" />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search voucher # or student"
            className="pl-9"
          />
        </div>
        <FilterSelect
          value={cycle}
          onChange={(v) => setParam("cycle", v || null)}
          options={[{ value: "", label: "All cycles" }, ...cycles]}
        />
        <FilterSelect
          value={status}
          onChange={(v) =>
            setParam("status", v === defaultStatus ? null : v)
          }
          options={STATUS_OPTIONS.map((o) => ({
            value: o.value,
            label: o.label,
          }))}
        />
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
            { value: "", label: classId ? "All sections" : "Pick class" },
            ...sections.map((s) => ({ value: s.id, label: s.name })),
          ]}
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
        {listQuery.isLoading ? (
          <div className="grid gap-2">
            <Skeleton className="h-12 rounded-lg" />
            <Skeleton className="h-12 rounded-lg" />
            <Skeleton className="h-12 rounded-lg" />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            anyFilterActive={anyFilterActive}
            canManage={canManage}
            onGenerate={() => setGenerateOpen(true)}
          />
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)] md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Voucher #</TableHead>
                    <TableHead>Student</TableHead>
                    <TableHead>Class · Section</TableHead>
                    <TableHead>Issue</TableHead>
                    <TableHead>Due</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead className="text-right">Paid</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-9" aria-label="Actions" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r, i) => (
                    <motion.tr
                      key={r.voucher.id}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.18, delay: i * 0.015 }}
                      className="border-b border-border-soft transition-colors hover:bg-primary-50/40"
                    >
                      <TableCell>
                        <Link
                          href={`/b/${branchId}/fees/vouchers/${r.voucher.id}`}
                          className="font-mono text-[12px] font-medium text-foreground hover:text-primary-700 hover:underline"
                        >
                          {r.voucher.voucherNumber}
                        </Link>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="font-medium text-foreground">
                            {r.student.firstName} {r.student.lastName}
                          </span>
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {r.student.grNumber}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {r.class?.name && r.section?.name
                          ? `${r.class.name} · ${r.section.name}`
                          : "—"}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {format(
                          new Date(r.voucher.issueDate as unknown as string),
                          "PP",
                        )}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {format(
                          new Date(r.voucher.dueDate as unknown as string),
                          "PP",
                        )}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatPKR(r.voucher.payableAmount)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-muted-foreground">
                        {formatPKR(r.voucher.paidAmount)}
                      </TableCell>
                      <TableCell>
                        <StatusPill status={r.voucher.status} />
                      </TableCell>
                      <TableCell className="px-2">
                        <RowActions
                          branchId={branchId}
                          voucherId={r.voucher.id}
                          canManage={canManage}
                        />
                      </TableCell>
                    </motion.tr>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* Mobile cards */}
            <ul className="grid gap-2 md:hidden">
              {rows.map((r) => (
                <li key={r.voucher.id}>
                  <Link
                    href={`/b/${branchId}/fees/vouchers/${r.voucher.id}`}
                    className="flex flex-col gap-1 rounded-xl border border-border-soft bg-card p-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[12px] font-medium">
                        {r.voucher.voucherNumber}
                      </span>
                      <StatusPill status={r.voucher.status} />
                    </div>
                    <span className="font-medium text-foreground">
                      {r.student.firstName} {r.student.lastName}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      Due{" "}
                      {format(
                        new Date(r.voucher.dueDate as unknown as string),
                        "PP",
                      )}{" "}
                      · {formatPKR(r.voucher.payableAmount)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>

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
            )}
          </>
        )}
      </div>

      <VoucherGenerationDialog
        open={generateOpen}
        onOpenChange={setGenerateOpen}
        branchId={branchId}
      />
    </>
  );
}

function StatusPill({ status }: { status: VoucherStatus }) {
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
  voucherId,
  canManage,
}: {
  branchId: string;
  voucherId: string;
  canManage: boolean;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Actions"
          onClick={(e) => e.stopPropagation()}
        >
          <MoreVertical className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        <DropdownMenuItem asChild>
          <Link href={`/b/${branchId}/fees/vouchers/${voucherId}`}>
            View
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link
            href={`/b/${branchId}/fees/vouchers/${voucherId}/print`}
            target="_blank"
          >
            <Printer className="size-4" /> Print
          </Link>
        </DropdownMenuItem>
        {canManage && (
          <DropdownMenuItem asChild>
            <Link
              href={`/b/${branchId}/fees/vouchers/${voucherId}?action=record-payment`}
            >
              Record payment
            </Link>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function EmptyState({
  anyFilterActive,
  canManage,
  onGenerate,
}: {
  anyFilterActive: boolean;
  canManage: boolean;
  onGenerate: () => void;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-border-soft bg-card px-6 py-14 text-center">
      <div className="mx-auto grid size-12 place-items-center rounded-full bg-primary-100 text-primary-700">
        <Receipt className="size-5" />
      </div>
      <h3 className="mt-3 text-base font-semibold text-foreground">
        {anyFilterActive ? "No vouchers match these filters" : "No vouchers yet"}
      </h3>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
        {anyFilterActive
          ? "Try clearing one or two filters."
          : "Generate vouchers for a class or branch-wide to get started."}
      </p>
      {!anyFilterActive && canManage && (
        <Button variant="action" className="mt-4" onClick={onGenerate}>
          <Plus className="size-4" /> Generate vouchers
        </Button>
      )}
    </div>
  );
}
