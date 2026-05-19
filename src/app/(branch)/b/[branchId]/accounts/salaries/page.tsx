// Salaries page. Same gate pattern as expenses — view_fees to read,
// manage_fees to mutate. canApprove is intentionally absent here:
// payroll/structures/advances don't have an approval flow.
import { gateBranchAccess } from "@/lib/branch-gate";
import { hasPermission } from "@/lib/permissions";
import { SalariesClient } from "@/components/branch/accounts/salaries-client";

export default async function BranchSalariesPage({
  params,
}: {
  params: Promise<{ branchId: string }>;
}) {
  const { branchId } = await params;
  const { role } = await gateBranchAccess(branchId, "view_fees");
  return (
    <SalariesClient
      branchId={branchId}
      canManage={hasPermission(role, "manage_fees")}
    />
  );
}
