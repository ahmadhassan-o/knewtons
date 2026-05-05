// Fees & vouchers landing. Top-level header + sub-tabs (Setup is the only
// implemented one in 9a; Vouchers / Payments / Defaulters / Reports land in
// 9b as ComingSoon stubs). Server-vetted on view_fees.
import { gateBranchAccess } from "@/lib/branch-gate";
import { hasPermission } from "@/lib/permissions";
import { FeesShell } from "@/components/branch/fees/fees-shell";

export default async function BranchFeesPage({
  params,
  searchParams,
}: {
  params: Promise<{ branchId: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { branchId } = await params;
  const sp = await searchParams;
  const { role } = await gateBranchAccess(branchId, "view_fees");

  return (
    <FeesShell
      branchId={branchId}
      activeTab={(sp.tab ?? "setup") as "setup" | "vouchers" | "payments" | "defaulters" | "reports"}
      canManage={hasPermission(role, "manage_fees")}
      canViewReports={hasPermission(role, "view_reports")}
    />
  );
}
