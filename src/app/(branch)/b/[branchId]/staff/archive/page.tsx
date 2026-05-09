// Archive of soft-deleted staff for a single branch. Server-vetted on
// view_students (the people pillar gate); restoration is gated to
// manage_team at the procedure layer.
import { gateBranchAccess } from "@/lib/branch-gate";
import { hasPermission } from "@/lib/permissions";
import { StaffArchive } from "@/components/branch/people/staff-archive";

export default async function StaffArchivePage({
  params,
}: {
  params: Promise<{ branchId: string }>;
}) {
  const { branchId } = await params;
  const { role } = await gateBranchAccess(branchId, "view_students");

  return (
    <StaffArchive
      branchId={branchId}
      canManage={hasPermission(role, "manage_team")}
    />
  );
}
