// Class tests hub. The list lives in a client component so filters
// (class, section, month range) can be URL-driven without a server
// round-trip per change.
import { gateBranchAccess } from "@/lib/branch-gate";
import { hasPermission } from "@/lib/permissions";
import { ClassTestsList } from "@/components/branch/class-tests/class-tests-list";

export default async function BranchClassTestsPage({
  params,
}: {
  params: Promise<{ branchId: string }>;
}) {
  const { branchId } = await params;
  const { role } = await gateBranchAccess(branchId, "manage_students");

  return (
    <ClassTestsList
      branchId={branchId}
      canManage={hasPermission(role, "manage_students")}
    />
  );
}
