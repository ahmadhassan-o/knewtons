// Expenses page. Gated on view_fees (everyone with finance read can
// see the list); record/edit gated on manage_fees; approve/reject gated
// on manage_institution. The page-level gate is a defence-in-depth
// re-check on top of the (branch) shell layout's vetting.
import { gateBranchAccess } from "@/lib/branch-gate";
import { hasPermission } from "@/lib/permissions";
import { ExpensesClient } from "@/components/branch/accounts/expenses-client";

export default async function BranchExpensesPage({
  params,
}: {
  params: Promise<{ branchId: string }>;
}) {
  const { branchId } = await params;
  const { role } = await gateBranchAccess(branchId, "view_fees");
  return (
    <ExpensesClient
      branchId={branchId}
      canManage={hasPermission(role, "manage_fees")}
      canApprove={hasPermission(role, "manage_institution")}
    />
  );
}
