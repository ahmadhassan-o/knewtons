// Branch-side audit log mirror. Reuses the same view component as
// /branches/<id>/audit but lives inside the branch shell so a branch
// session sees it under their own /b/<id>/* tree. Permission gate:
// gateBranchAccess with view_dashboard — the universal floor every
// active branch member already passes. The tRPC procedure does its
// own scoped check, so widening this gate doesn't open data leaks.
import { gateBranchAccess } from "@/lib/branch-gate";
import { BranchAuditLogView } from "@/components/branch/audit/branch-audit-log-view";

export default async function BranchSideAuditPage({
  params,
}: {
  params: Promise<{ branchId: string }>;
}) {
  const { branchId } = await params;
  const { branch } = await gateBranchAccess(branchId, "view_dashboard");
  return (
    <BranchAuditLogView branchId={branchId} branchName={branch.name} />
  );
}
