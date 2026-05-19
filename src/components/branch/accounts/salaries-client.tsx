// Salaries page client. Two stacked panels visible in Stage 6:
//   - Staff salary structures: one row per staff, basic + allowances
//     total + deductions total + attendance-linked indicator. "Edit
//     structure" opens the structure dialog.
//   - Active advances: list with remaining + monthly deduction, cancel
//     action; "Give advance" button opens the advance dialog.
// Stage 7 will prepend a "Run payroll" / register panel above these.
"use client";
import * as React from "react";
import { toast } from "sonner";
import {
  Plus,
  Pencil,
  XCircle,
  Wallet,
  ArrowDownToLine,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { formatPKR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AccountsTabs } from "./accounts-tabs";
import {
  SalaryStructureDialog,
  type StructureDialogInitial,
} from "./salary-structure-dialog";
import { AdvanceDialog } from "./advance-dialog";
import { PayrollRunSection } from "./payroll-run-section";

export function SalariesClient({
  branchId,
  canManage,
}: {
  branchId: string;
  canManage: boolean;
}) {
  const utils = trpc.useUtils();
  const structuresQuery = trpc.salary.structureList.useQuery({ branchId });
  const advancesQuery = trpc.salary.advanceList.useQuery({
    branchId,
    status: "active",
  });
  const cancelAdvance = trpc.salary.advanceCancel.useMutation();

  const [structureDialog, setStructureDialog] = React.useState<{
    open: boolean;
    staffId: string;
    staffName: string;
    initial: StructureDialogInitial | null;
  } | null>(null);
  const [advanceOpen, setAdvanceOpen] = React.useState(false);

  // Load components only when we need to populate the edit dialog —
  // structureByStaff returns structure + components, but we fire it
  // on-demand via getQueryData / fetchQuery.
  async function openStructureFor(
    staffId: string,
    staffName: string,
  ) {
    const data = await utils.salary.structureByStaff.fetch({ staffId });
    const initial: StructureDialogInitial | null = data.structure
      ? {
          basicSalary: data.structure.basicSalary,
          attendanceLinked: data.structure.attendanceLinked,
          effectiveFrom: data.structure.effectiveFrom,
          components: data.components.map((c) => ({
            kind: c.kind,
            label: c.label,
            amount: c.amount,
          })),
        }
      : null;
    setStructureDialog({ open: true, staffId, staffName, initial });
  }

  async function handleCancelAdvance(id: string) {
    if (!confirm("Cancel this advance? No further deductions will be taken."))
      return;
    try {
      await cancelAdvance.mutateAsync({ id });
      toast.success("Advance cancelled.");
      await utils.salary.advanceList.invalidate({ branchId });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  const structures = structuresQuery.data ?? [];
  const advances = advancesQuery.data ?? [];

  // Pre-build staff option list for the advance dialog.
  const staffOptions = structures.map((r) => ({
    id: r.staff.id,
    firstName: r.staff.firstName,
    lastName: r.staff.lastName,
  }));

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

      <AccountsTabs branchId={branchId} active="salaries" />

      {/* Run payroll + register */}
      <PayrollRunSection branchId={branchId} canManage={canManage} />

      {/* Structures */}
      <section className="rounded-2xl border border-border-soft bg-card">
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border-soft px-5 py-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold tracking-tight text-foreground md:text-lg">
              <Wallet className="size-4 text-primary-700" />
              Staff salary structures
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              One standing setup per staff member. Used as the basis for every
              monthly payslip until changed.
            </p>
          </div>
        </header>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="border-b border-border-soft bg-background-subtle/50 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-5 py-2">Staff</th>
                <th className="px-3 py-2">Designation</th>
                <th className="px-3 py-2 text-right">Basic</th>
                <th className="px-3 py-2 text-right">Allowances</th>
                <th className="px-3 py-2 text-right">Deductions</th>
                <th className="px-3 py-2">Attendance link</th>
                <th className="px-3 py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-soft">
              {structuresQuery.isLoading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-6">
                    <Skeleton className="h-6 w-full" />
                  </td>
                </tr>
              ) : structures.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-10 text-center text-sm text-muted-foreground"
                  >
                    No staff in this branch yet. Add staff first, then come back to set salary
                    structures.
                  </td>
                </tr>
              ) : (
                structures.map(({ staff: s, structure }) => (
                  <StructureRow
                    key={s.id}
                    staff={s}
                    structure={structure}
                    canManage={canManage}
                    onEdit={() =>
                      openStructureFor(s.id, `${s.firstName} ${s.lastName}`)
                    }
                  />
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Advances */}
      <section className="rounded-2xl border border-border-soft bg-card">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border-soft px-5 py-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold tracking-tight text-foreground md:text-lg">
              <ArrowDownToLine className="size-4 text-amber-600" />
              Active advances (peshgi)
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              The salary generator auto-deducts up to the monthly amount in each
              payslip until cleared.
            </p>
          </div>
          {canManage && (
            <Button
              size="sm"
              variant="action"
              onClick={() => setAdvanceOpen(true)}
              disabled={structures.length === 0}
            >
              <Plus className="size-4" /> Give advance
            </Button>
          )}
        </header>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="border-b border-border-soft bg-background-subtle/50 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-5 py-2">Staff</th>
                <th className="px-3 py-2 text-right">Total</th>
                <th className="px-3 py-2 text-right">Monthly</th>
                <th className="px-3 py-2 text-right">Remaining</th>
                <th className="px-3 py-2">Starts</th>
                <th className="px-3 py-2">Reason</th>
                <th className="px-3 py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-soft">
              {advancesQuery.isLoading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-6">
                    <Skeleton className="h-6 w-full" />
                  </td>
                </tr>
              ) : advances.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-10 text-center text-sm text-muted-foreground"
                  >
                    No active advances.
                  </td>
                </tr>
              ) : (
                advances.map(({ advance, staff: s }) => (
                  <tr key={advance.id}>
                    <td className="px-5 py-2">
                      <div className="font-medium">
                        {s.firstName} {s.lastName}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {s.designation}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatPKR(advance.totalAmount)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatPKR(advance.monthlyDeduction)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums font-semibold text-primary-700">
                      {formatPKR(advance.remainingAmount)}
                    </td>
                    <td className="px-3 py-2 tabular-nums">
                      {advance.startedMonth}
                    </td>
                    <td className="px-3 py-2 text-muted-foreground">
                      {advance.reason ?? "—"}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex justify-end">
                        {canManage && (
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label="Cancel advance"
                            onClick={() => handleCancelAdvance(advance.id)}
                          >
                            <XCircle className="size-4 text-danger-fg" />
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
      </section>

      {structureDialog && (
        <SalaryStructureDialog
          open={structureDialog.open}
          onOpenChange={(o) =>
            setStructureDialog((prev) =>
              prev ? { ...prev, open: o } : prev,
            )
          }
          branchId={branchId}
          staffId={structureDialog.staffId}
          staffName={structureDialog.staffName}
          initial={structureDialog.initial}
        />
      )}
      <AdvanceDialog
        open={advanceOpen}
        onOpenChange={setAdvanceOpen}
        branchId={branchId}
        staffOptions={staffOptions}
      />
    </div>
  );
}

function StructureRow({
  staff,
  structure,
  canManage,
  onEdit,
}: {
  staff: {
    id: string;
    firstName: string;
    lastName: string;
    designation: string;
  };
  structure: {
    id: string;
    basicSalary: string;
    attendanceLinked: boolean;
  } | null;
  canManage: boolean;
  onEdit: () => void;
}) {
  // Allowance/deduction totals on the row are computed by a fetched
  // sub-query on edit — at list time we just show basic + a chip
  // indicating whether a structure exists. Keeps the list query cheap.
  return (
    <tr>
      <td className="px-5 py-2">
        <div className="font-medium">
          {staff.firstName} {staff.lastName}
        </div>
      </td>
      <td className="px-3 py-2 text-muted-foreground">{staff.designation}</td>
      <td className="px-3 py-2 text-right tabular-nums">
        {structure ? formatPKR(structure.basicSalary) : "—"}
      </td>
      <td className="px-3 py-2 text-right text-muted-foreground">—</td>
      <td className="px-3 py-2 text-right text-muted-foreground">—</td>
      <td className="px-3 py-2">
        {structure ? (
          <span
            className={cn(
              "inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ring-1 ring-inset",
              structure.attendanceLinked
                ? "bg-warning-bg text-warning-fg ring-warning/20"
                : "bg-background-subtle text-muted-foreground ring-border-soft",
            )}
          >
            {structure.attendanceLinked ? "Linked" : "Manual"}
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">No structure</span>
        )}
      </td>
      <td className="px-3 py-2 text-right">
        {canManage && (
          <Button size="sm" variant="outline" onClick={onEdit}>
            <Pencil className="size-3.5" />
            {structure ? "Edit structure" : "Set structure"}
          </Button>
        )}
      </td>
    </tr>
  );
}
