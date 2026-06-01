// Monthly payroll run + salary register. Generate is idempotent — paid
// rows are skipped server-side and never overwritten. The "Mark all
// paid" header action only touches unpaid rows; advance decrement +
// auto-cleared transitions happen as part of the paid transition.
"use client";
import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  PlayCircle,
  Loader2,
  Printer,
  Check,
  AlertCircle,
  Users,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { formatPKR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { SetupGate } from "@/components/branch/common/setup-gate";

function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function PayrollRunSection({
  branchId,
  canManage,
}: {
  branchId: string;
  canManage: boolean;
}) {
  const utils = trpc.useUtils();
  const [payMonth, setPayMonth] = React.useState<string>(currentMonth());

  const registerQuery = trpc.salary.list.useQuery({ branchId, payMonth });
  const summaryQuery = trpc.salary.summary.useQuery({ branchId, payMonth });
  // Surface staff with no structure (excluded from generation).
  const structuresQuery = trpc.salary.structureList.useQuery({ branchId });

  const generate = trpc.salary.generateMonth.useMutation();
  const markPaid = trpc.salary.markPaid.useMutation();
  const markAllPaid = trpc.salary.bulkMarkPaid.useMutation();

  async function refresh() {
    await Promise.all([
      utils.salary.list.invalidate({ branchId, payMonth }),
      utils.salary.summary.invalidate({ branchId, payMonth }),
      utils.salary.advanceList.invalidate({ branchId }),
    ]);
  }

  async function handleGenerate() {
    try {
      const r = await generate.mutateAsync({ branchId, payMonth });
      toast.success(
        `Payroll generated for ${payMonth}: ${r.created} new, ${r.updated} updated, ${r.skippedPaid} paid (skipped).`,
      );
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  async function handleMarkPaid(id: string, name: string) {
    try {
      await markPaid.mutateAsync({ id });
      toast.success(`${name} marked paid.`);
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  async function handleMarkAllPaid() {
    if (
      !confirm(
        `Mark all unpaid payslips for ${payMonth} as paid? This decrements advances and is recorded in the audit log.`,
      )
    )
      return;
    try {
      const r = await markAllPaid.mutateAsync({ branchId, payMonth });
      toast.success(`${r.marked} payslip${r.marked === 1 ? "" : "s"} marked paid.`);
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  const rows = registerQuery.data ?? [];
  const totals = summaryQuery.data;
  const allStaff = structuresQuery.data ?? [];
  const staffWithoutStructure = allStaff.filter((r) => !r.structure);

  // Setup gate: nothing to run if there's no staff at all in the
  // branch. (Staff exist but unconfigured structures keeps falling
  // through to the existing yellow banner below.) Reuses
  // salary.structureList — same query already used to populate the
  // register and the structure list — so no parallel check.
  const structuresLoaded = !structuresQuery.isLoading;
  if (structuresLoaded && allStaff.length === 0) {
    return (
      <SetupGate
        icon={<Users className="size-7" />}
        title="Add staff and configure salaries first"
        description="Payroll generates one payslip per staff member each month. Add staff to this branch (then set their salary structures) before running payroll."
        primaryCta={{
          label: "Add staff",
          href: `/b/${branchId}/staff`,
        }}
      />
    );
  }

  return (
    <section className="rounded-2xl border border-border-soft bg-card">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-border-soft px-5 py-4">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold tracking-tight text-foreground md:text-lg">
            <PlayCircle className="size-4 text-primary-700" />
            Monthly payroll run
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Generates one payslip per staff per month. Re-running updates only
            unpaid rows — paid rows are locked.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Pay month
            <Input
              type="month"
              value={payMonth}
              onChange={(e) => setPayMonth(e.target.value)}
              className="h-9 w-40"
            />
          </label>
          {canManage && (
            <>
              <Button
                onClick={handleGenerate}
                disabled={generate.isPending}
                variant="action"
                size="sm"
              >
                {generate.isPending && <Loader2 className="size-4 animate-spin" />}
                Generate payslips
              </Button>
              <Button
                onClick={handleMarkAllPaid}
                disabled={markAllPaid.isPending || rows.length === 0}
                variant="outline"
                size="sm"
              >
                {markAllPaid.isPending && <Loader2 className="size-4 animate-spin" />}
                Mark all paid
              </Button>
            </>
          )}
        </div>
      </header>

      {staffWithoutStructure.length > 0 && (
        <div className="flex items-start gap-2 border-b border-border-soft bg-warning-bg/50 px-5 py-3 text-xs text-warning-fg">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <div>
            <b>
              {staffWithoutStructure.length} staff member
              {staffWithoutStructure.length === 1 ? "" : "s"} without a salary
              structure
            </b>{" "}
            — they&apos;re excluded from the register until you set one.
            <ul className="mt-1 list-inside list-disc">
              {staffWithoutStructure.slice(0, 6).map((s) => (
                <li key={s.staff.id}>
                  {s.staff.firstName} {s.staff.lastName}
                  <span className="ml-1 text-warning-fg/70">
                    ({s.staff.designation})
                  </span>
                </li>
              ))}
              {staffWithoutStructure.length > 6 && (
                <li className="text-warning-fg/70">
                  …and {staffWithoutStructure.length - 6} more
                </li>
              )}
            </ul>
          </div>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="border-b border-border-soft bg-background-subtle/50 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-5 py-2">Staff</th>
              <th className="px-3 py-2 text-right">Basic</th>
              <th className="px-3 py-2 text-right">+ Allow</th>
              <th className="px-3 py-2 text-right">− Ded</th>
              <th className="px-3 py-2 text-right">− Advance</th>
              <th className="px-3 py-2 text-right">− Attend</th>
              <th className="px-3 py-2 text-right">NET</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-soft">
            {registerQuery.isLoading ? (
              <tr>
                <td colSpan={9} className="px-5 py-6">
                  <Skeleton className="h-6 w-full" />
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td
                  colSpan={9}
                  className="px-5 py-10 text-center text-sm text-muted-foreground"
                >
                  No payslips for {payMonth} yet — click <b>Generate payslips</b>{" "}
                  to create the register.
                </td>
              </tr>
            ) : (
              rows.map(({ payslip, staff }) => (
                <tr key={payslip.id}>
                  <td className="px-5 py-2">
                    <div className="font-medium text-foreground">
                      {staff.firstName} {staff.lastName}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {staff.designation}
                    </div>
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {formatPKR(payslip.basicSalary)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {formatPKR(payslip.allowancesTotal)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-danger-fg">
                    {formatPKR(payslip.deductionsTotal)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-danger-fg">
                    {formatPKR(payslip.advanceDeduction)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">
                    {formatPKR(payslip.attendanceDeduction)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums font-semibold text-primary-700">
                    {formatPKR(payslip.netPay)}
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={cn(
                        "inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ring-1 ring-inset",
                        payslip.status === "paid"
                          ? "bg-success-bg text-success-fg ring-success/20"
                          : "bg-warning-bg text-warning-fg ring-warning/20",
                      )}
                    >
                      {payslip.status === "paid" ? "Paid" : "Unpaid"}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex items-center justify-end gap-1">
                      <Link
                        href={`/b/${branchId}/accounts/salaries/${payslip.id}/print`}
                        target="_blank"
                        className="inline-flex h-8 items-center rounded-md px-2 text-xs font-medium text-muted-foreground hover:bg-primary-50 hover:text-primary-700"
                      >
                        <Printer className="size-3.5" /> Print
                      </Link>
                      {canManage && payslip.status === "unpaid" && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            handleMarkPaid(
                              payslip.id,
                              `${staff.firstName} ${staff.lastName}`,
                            )
                          }
                          disabled={markPaid.isPending}
                        >
                          <Check className="size-3.5" /> Mark paid
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
          {rows.length > 0 && totals && (
            <tfoot className="border-t border-border-soft bg-background-subtle/40 text-sm font-semibold">
              <tr>
                <td className="px-5 py-2">Totals</td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {formatPKR(totals.totalBasic)}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {formatPKR(totals.totalAllowances)}
                </td>
                <td className="px-3 py-2 text-right tabular-nums text-danger-fg">
                  {formatPKR(totals.totalDeductions)}
                </td>
                <td className="px-3 py-2 text-right tabular-nums text-danger-fg">
                  {formatPKR(totals.totalAdvanceDed)}
                </td>
                <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">
                  Rs 0.00
                </td>
                <td className="px-3 py-2 text-right tabular-nums text-primary-700">
                  {formatPKR(totals.totalNet)}
                </td>
                <td className="px-3 py-2 text-xs text-muted-foreground">
                  {totals.paidCount} paid · {totals.unpaidCount} unpaid
                </td>
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </section>
  );
}
