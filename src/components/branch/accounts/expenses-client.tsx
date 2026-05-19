// Expenses list + filters + record/edit dialogs + approve/reject for
// owner-level users. Branch reads on view_fees; writes on manage_fees;
// approvals on manage_institution.
"use client";
import * as React from "react";
import { toast } from "sonner";
import {
  Plus,
  Loader2,
  Filter,
  Pencil,
  Trash2,
  CheckCircle2,
  XCircle,
  Settings2,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { formatPKR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { AccountsTabs } from "./accounts-tabs";
import { ExpenseDialog, type ExpenseDialogInitial } from "./expense-dialog";
import { ExpenseCategoriesDialog } from "./expense-categories-dialog";

type ExpenseStatus = "recorded" | "pending" | "approved" | "rejected";

const STATUS_LABEL: Record<ExpenseStatus, string> = {
  recorded: "Recorded",
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
};

const STATUS_TONE: Record<ExpenseStatus, string> = {
  recorded: "bg-info-bg text-info-fg ring-info/20",
  pending: "bg-warning-bg text-warning-fg ring-warning/20",
  approved: "bg-success-bg text-success-fg ring-success/20",
  rejected: "bg-danger-bg text-danger-fg ring-danger/20",
};

const METHOD_LABEL: Record<string, string> = {
  cash: "Cash",
  bank_transfer: "Bank",
  cheque: "Cheque",
  other: "Other",
};

function firstOfMonth(d: Date = new Date()): string {
  const s = new Date(d.getFullYear(), d.getMonth(), 1);
  return s.toISOString().slice(0, 10);
}

function todayStr(d: Date = new Date()): string {
  return d.toISOString().slice(0, 10);
}

export function ExpensesClient({
  branchId,
  canManage,
  canApprove,
}: {
  branchId: string;
  canManage: boolean;
  canApprove: boolean;
}) {
  const utils = trpc.useUtils();
  const [categoryId, setCategoryId] = React.useState<string>("");
  const [status, setStatus] = React.useState<ExpenseStatus | "">("");
  const [dateFrom, setDateFrom] = React.useState<string>(firstOfMonth());
  const [dateTo, setDateTo] = React.useState<string>(todayStr());

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ExpenseDialogInitial | null>(
    null,
  );
  const [categoriesOpen, setCategoriesOpen] = React.useState(false);

  const approvalQuery = trpc.expense.approvalSetting.useQuery();
  const approvalRequired = !!approvalQuery.data?.expensesApprovalRequired;

  const listQuery = trpc.expense.list.useQuery({
    branchId,
    categoryId: categoryId || undefined,
    status: status || undefined,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
  });

  const summaryQuery = trpc.expense.summary.useQuery({
    branchId,
    dateFrom,
    dateTo,
  });

  const categoriesQuery = trpc.expense.categoryList.useQuery({ branchId });
  const approve = trpc.expense.approve.useMutation();
  const reject = trpc.expense.reject.useMutation();
  const remove = trpc.expense.delete.useMutation();

  async function handleApprove(id: string) {
    try {
      await approve.mutateAsync({ id });
      toast.success("Expense approved.");
      await utils.expense.list.invalidate({ branchId });
      await utils.expense.summary.invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  async function handleReject(id: string) {
    const reason = prompt("Rejection reason?");
    if (!reason || !reason.trim()) return;
    try {
      await reject.mutateAsync({ id, reason: reason.trim() });
      toast.success("Expense rejected.");
      await utils.expense.list.invalidate({ branchId });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this expense? It will be removed from listings."))
      return;
    try {
      await remove.mutateAsync({ id });
      toast.success("Deleted.");
      await utils.expense.list.invalidate({ branchId });
      await utils.expense.summary.invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  const rows = listQuery.data ?? [];
  const summary = summaryQuery.data;

  return (
    <div className="flex flex-col gap-5 px-4 py-6 sm:px-6 lg:px-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Accounts
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Expenses + staff salary for this branch.
        </p>
      </div>

      <AccountsTabs branchId={branchId} active="expenses" />

      {/* Summary */}
      <div className="grid gap-3 sm:grid-cols-3">
        <SummaryCard
          label="Total this range"
          value={summary ? `Rs ${Number(summary.grandTotal).toLocaleString()}` : "—"}
          loading={summaryQuery.isLoading}
        />
        <SummaryCard
          label="Categories with spend"
          value={summary ? String(summary.rows.length) : "—"}
          loading={summaryQuery.isLoading}
        />
        <SummaryCard
          label="Approval mode"
          value={approvalRequired ? "Required" : "Off"}
          loading={approvalQuery.isLoading}
        />
      </div>

      {/* Filters + actions */}
      <div className="flex flex-wrap items-end gap-2 rounded-2xl border border-border-soft bg-card p-4">
        <Filter className="size-4 text-muted-foreground" />
        <FilterField label="From">
          <Input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="h-9 w-40"
          />
        </FilterField>
        <FilterField label="To">
          <Input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="h-9 w-40"
          />
        </FilterField>
        <FilterField label="Category">
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="h-9 w-44 rounded-md border border-input bg-card px-2 text-sm"
          >
            <option value="">All</option>
            {(categoriesQuery.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </FilterField>
        <FilterField label="Status">
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as ExpenseStatus | "")}
            className="h-9 w-36 rounded-md border border-input bg-card px-2 text-sm"
          >
            <option value="">All</option>
            <option value="recorded">Recorded</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
        </FilterField>
        <div className="ml-auto flex flex-wrap gap-2">
          {canManage && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCategoriesOpen(true)}
            >
              <Settings2 className="size-4" /> Manage categories
            </Button>
          )}
          {canManage && (
            <Button
              variant="action"
              size="sm"
              onClick={() => {
                setEditing(null);
                setDialogOpen(true);
              }}
            >
              <Plus className="size-4" /> Record expense
            </Button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-2xl border border-border-soft bg-card">
        <table className="min-w-full text-sm">
          <thead className="border-b border-border-soft bg-background-subtle/50 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-3 py-2">Date</th>
              <th className="px-3 py-2">Category</th>
              <th className="px-3 py-2">Vendor / note</th>
              <th className="px-3 py-2 text-right">Amount</th>
              <th className="px-3 py-2">Method</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-soft">
            {listQuery.isLoading ? (
              <tr>
                <td colSpan={7} className="px-3 py-6">
                  <Skeleton className="h-6 w-full" />
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-10 text-center text-sm text-muted-foreground">
                  No expenses match the current filters.
                </td>
              </tr>
            ) : (
              rows.map(({ expense, category }) => (
                <tr key={expense.id} className="align-middle">
                  <td className="px-3 py-2 tabular-nums">
                    {expense.expenseDate}
                  </td>
                  <td className="px-3 py-2">{category.name}</td>
                  <td className="px-3 py-2">
                    <div className="text-foreground">
                      {expense.vendor || "—"}
                    </div>
                    {expense.description && (
                      <div className="text-xs text-muted-foreground">
                        {expense.description}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {formatPKR(expense.amount)}
                  </td>
                  <td className="px-3 py-2">
                    {METHOD_LABEL[expense.paymentMethod] ?? expense.paymentMethod}
                    {expense.referenceNo && (
                      <div className="text-xs text-muted-foreground">
                        Ref: {expense.referenceNo}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={cn(
                        "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset",
                        STATUS_TONE[expense.status as ExpenseStatus],
                      )}
                    >
                      {STATUS_LABEL[expense.status as ExpenseStatus]}
                    </span>
                    {expense.status === "rejected" &&
                      expense.rejectionReason && (
                        <div className="mt-1 text-xs text-danger-fg">
                          {expense.rejectionReason}
                        </div>
                      )}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap items-center justify-end gap-1">
                      {canApprove && expense.status === "pending" && (
                        <>
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label="Approve"
                            disabled={approve.isPending}
                            onClick={() => handleApprove(expense.id)}
                          >
                            {approve.isPending ? (
                              <Loader2 className="size-4 animate-spin" />
                            ) : (
                              <CheckCircle2 className="size-4 text-success-fg" />
                            )}
                          </Button>
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label="Reject"
                            disabled={reject.isPending}
                            onClick={() => handleReject(expense.id)}
                          >
                            <XCircle className="size-4 text-danger-fg" />
                          </Button>
                        </>
                      )}
                      {canManage && expense.status !== "approved" && (
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label="Edit"
                          onClick={() => {
                            setEditing({
                              id: expense.id,
                              categoryId: expense.categoryId,
                              amount: expense.amount,
                              expenseDate: expense.expenseDate,
                              vendor: expense.vendor,
                              description: expense.description,
                              paymentMethod:
                                expense.paymentMethod as ExpenseDialogInitial["paymentMethod"],
                              referenceNo: expense.referenceNo,
                            });
                            setDialogOpen(true);
                          }}
                        >
                          <Pencil className="size-4" />
                        </Button>
                      )}
                      {canManage && (
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label="Delete"
                          onClick={() => handleDelete(expense.id)}
                        >
                          <Trash2 className="size-4 text-danger-fg" />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* By-category breakdown */}
      {summary && summary.rows.length > 0 && (
        <div className="rounded-2xl border border-border-soft bg-card p-4">
          <h3 className="text-sm font-semibold text-foreground">
            By category in this range
          </h3>
          <ul className="mt-3 divide-y divide-border-soft text-sm">
            {summary.rows
              .slice()
              .sort((a, b) => Number(b.total) - Number(a.total))
              .map((r) => (
                <li
                  key={r.categoryId}
                  className="flex items-center justify-between py-1.5"
                >
                  <span className="text-foreground">{r.categoryName}</span>
                  <span className="tabular-nums">
                    {formatPKR(r.total)}{" "}
                    <span className="text-xs text-muted-foreground">
                      ({r.count})
                    </span>
                  </span>
                </li>
              ))}
          </ul>
        </div>
      )}

      <ExpenseDialog
        open={dialogOpen}
        onOpenChange={(o) => {
          setDialogOpen(o);
          if (!o) setEditing(null);
        }}
        branchId={branchId}
        approvalRequired={approvalRequired}
        initial={editing ?? undefined}
      />
      <ExpenseCategoriesDialog
        open={categoriesOpen}
        onOpenChange={setCategoriesOpen}
        branchId={branchId}
      />
    </div>
  );
}

function SummaryCard({
  label,
  value,
  loading,
}: {
  label: string;
  value: string;
  loading?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-border-soft bg-card p-4">
      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      {loading ? (
        <Skeleton className="mt-2 h-7 w-32" />
      ) : (
        <p className="mt-1 text-xl font-bold tabular-nums text-foreground">
          {value}
        </p>
      )}
    </div>
  );
}

function FilterField({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
      {label}
      {children}
    </label>
  );
}
