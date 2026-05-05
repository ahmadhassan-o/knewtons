// Voucher detail. Server vets view_fees; the client component owns
// print / cancel / regenerate / record-payment dialogs.
import { gateBranchAccess } from "@/lib/branch-gate";
import { hasPermission } from "@/lib/permissions";
import { VoucherDetail } from "@/components/branch/fees/voucher-detail";

export default async function BranchVoucherDetailPage({
  params,
}: {
  params: Promise<{ branchId: string; id: string }>;
}) {
  const { branchId, id } = await params;
  const { role } = await gateBranchAccess(branchId, "view_fees");

  return (
    <VoucherDetail
      branchId={branchId}
      voucherId={id}
      canManage={hasPermission(role, "manage_fees")}
    />
  );
}
