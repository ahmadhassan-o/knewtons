// Owner-only consolidated accounts view. Read-only rollup that pulls
// expense.ownerSummary + salary.ownerSummary + expense.pendingForOwner
// — gated on manage_branches at the procedure level. Branch admins
// never see this page (the sidebar entry is also permission-gated).
"use client";
import * as React from "react";
import { toast } from "sonner";
import {
  Wallet,
  Building2,
  CheckCircle2,
  XCircle,
  Loader2,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { formatPKR } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";

function firstOfMonth(d: Date = new Date()): string {
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
}

function todayStr(d: Date = new Date()): string {
  return d.toISOString().slice(0, 10);
}

function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function OwnerAccounts() {
  const utils = trpc.useUtils();
  const [dateFrom, setDateFrom] = React.useState<string>(firstOfMonth());
  const [dateTo, setDateTo] = React.useState<string>(todayStr());
  const [payMonth, setPayMonth] = React.useState<string>(currentMonth());

  const expSummary = trpc.expense.ownerSummary.useQuery({ dateFrom, dateTo });
  const salSummary = trpc.salary.ownerSummary.useQuery({ payMonth });
  const pending = trpc.expense.pendingForOwner.useQuery();
  const approve = trpc.expense.approve.useMutation();
  const reject = trpc.expense.reject.useMutation();

  async function refreshPending() {
    await Promise.all([
      utils.expense.pendingForOwner.invalidate(),
      utils.expense.ownerSummary.invalidate(),
    ]);
  }

  async function handleApprove(id: string) {
    try {
      await approve.mutateAsync({ id });
      toast.success("Approved.");
      await refreshPending();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  async function handleReject(id: string) {
    const reason = prompt("Rejection reason?");
    if (!reason || !reason.trim()) return;
    try {
      await reject.mutateAsync({ id, reason: reason.trim() });
      toast.success("Rejected.");
      await refreshPending();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  const pendingRows = pending.data ?? [];

  return (
    <div className="flex flex-col gap-5 px-4 py-6 sm:px-6 lg:px-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Accounts (consolidated)
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Cross-branch expense and salary rollup. Read-only summary; per-branch
          recording happens inside each branch shell.
        </p>
      </div>

      {/* Pending approvals */}
      <section className="rounded-2xl border border-border-soft bg-card">
        <header className="flex items-center justify-between gap-3 border-b border-border-soft px-5 py-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold tracking-tight text-foreground md:text-lg">
              <CheckCircle2 className="size-4 text-primary-700" />
              Pending expense approvals
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Only appears when an institution has approval required turned on.
            </p>
          </div>
          {pendingRows.length > 0 && (
            <span className="rounded-full bg-warning-bg px-2 py-0.5 text-xs font-semibold text-warning-fg">
              {pendingRows.length} pending
            </span>
          )}
        </header>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="border-b border-border-soft bg-background-subtle/50 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-5 py-2">Branch</th>
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">Category</th>
                <th className="px-3 py-2">Vendor</th>
                <th className="px-3 py-2 text-right">Amount</th>
                <th className="px-3 py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-soft">
              {pending.isLoading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-6">
                    <Skeleton className="h-6 w-full" />
                  </td>
                </tr>
              ) : pendingRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-10 text-center text-sm text-muted-foreground"
                  >
                    No pending expenses.
                  </td>
                </tr>
              ) : (
                pendingRows.map(({ expense, branch, category }) => (
                  <tr key={expense.id}>
                    <td className="px-5 py-2 font-medium">{branch.name}</td>
                    <td className="px-3 py-2 tabular-nums">
                      {expense.expenseDate}
                    </td>
                    <td className="px-3 py-2">{category.name}</td>
                    <td className="px-3 py-2 text-muted-foreground">
                      {expense.vendor ?? "—"}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatPKR(expense.amount)}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex justify-end gap-1">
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
                          onClick={() => handleReject(expense.id)}
                        >
                          <XCircle className="size-4 text-danger-fg" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Expenses by branch */}
      <section className="rounded-2xl border border-border-soft bg-card">
        <header className="flex flex-wrap items-end justify-between gap-3 border-b border-border-soft px-5 py-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold tracking-tight text-foreground md:text-lg">
              <Building2 className="size-4 text-blue-600" />
              Expenses by branch
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Recorded / approved / pending expenses in the chosen range.
              Rejected and deleted rows are excluded.
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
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
          </div>
        </header>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="border-b border-border-soft bg-background-subtle/50 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-5 py-2">Branch</th>
                <th className="px-3 py-2 text-right">Expenses</th>
                <th className="px-3 py-2 text-right">Count</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-soft">
              {expSummary.isLoading ? (
                <tr>
                  <td colSpan={3} className="px-5 py-6">
                    <Skeleton className="h-6 w-full" />
                  </td>
                </tr>
              ) : !expSummary.data || expSummary.data.rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={3}
                    className="px-5 py-10 text-center text-sm text-muted-foreground"
                  >
                    No expenses recorded in this range.
                  </td>
                </tr>
              ) : (
                expSummary.data.rows.map((r) => (
                  <tr key={r.branchId}>
                    <td className="px-5 py-2">{r.branchName}</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatPKR(r.total)}
                    </td>
                    <td className="px-3 py-2 text-right text-muted-foreground">
                      {r.count}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {expSummary.data && expSummary.data.rows.length > 0 && (
              <tfoot className="border-t border-border-soft bg-background-subtle/40 text-sm font-semibold">
                <tr>
                  <td className="px-5 py-2">Total</td>
                  <td className="px-3 py-2 text-right tabular-nums text-primary-700">
                    {formatPKR(expSummary.data.grandTotal)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>

      {/* Salaries by branch */}
      <section className="rounded-2xl border border-border-soft bg-card">
        <header className="flex flex-wrap items-end justify-between gap-3 border-b border-border-soft px-5 py-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold tracking-tight text-foreground md:text-lg">
              <Wallet className="size-4 text-emerald-600" />
              Salaries by branch
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Sum of net pay across all payslips for the chosen pay month,
              regardless of paid/unpaid status.
            </p>
          </div>
          <FilterField label="Pay month">
            <Input
              type="month"
              value={payMonth}
              onChange={(e) => setPayMonth(e.target.value)}
              className="h-9 w-40"
            />
          </FilterField>
        </header>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="border-b border-border-soft bg-background-subtle/50 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-5 py-2">Branch</th>
                <th className="px-3 py-2 text-right">Net pay</th>
                <th className="px-3 py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-soft">
              {salSummary.isLoading ? (
                <tr>
                  <td colSpan={3} className="px-5 py-6">
                    <Skeleton className="h-6 w-full" />
                  </td>
                </tr>
              ) : !salSummary.data || salSummary.data.rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={3}
                    className="px-5 py-10 text-center text-sm text-muted-foreground"
                  >
                    No payslips for {payMonth}. Each branch generates payroll
                    inside its own /accounts/salaries page.
                  </td>
                </tr>
              ) : (
                salSummary.data.rows.map((r) => (
                  <tr key={r.branchId}>
                    <td className="px-5 py-2">{r.branchName}</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatPKR(r.totalNet)}
                    </td>
                    <td className="px-3 py-2 text-xs text-muted-foreground">
                      {r.paidCount} paid · {r.unpaidCount} unpaid
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {salSummary.data && salSummary.data.rows.length > 0 && (
              <tfoot className="border-t border-border-soft bg-background-subtle/40 text-sm font-semibold">
                <tr>
                  <td className="px-5 py-2">Total</td>
                  <td className="px-3 py-2 text-right tabular-nums text-primary-700">
                    {formatPKR(salSummary.data.grandTotal)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>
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
