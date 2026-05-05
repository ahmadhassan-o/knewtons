// Staff profile. Server vets view_students; the client component owns
// tab state, dialogs, and tRPC fetches.
import { gateBranchAccess } from "@/lib/branch-gate";
import { hasPermission } from "@/lib/permissions";
import { StaffProfile } from "@/components/branch/people/staff-profile";

export default async function BranchStaffProfilePage({
  params,
}: {
  params: Promise<{ branchId: string; id: string }>;
}) {
  const { branchId, id } = await params;
  const { role } = await gateBranchAccess(branchId, "view_students");

  return (
    <StaffProfile
      branchId={branchId}
      staffId={id}
      canManage={hasPermission(role, "manage_team")}
      canViewCompensation={role === "owner" || role === "hr"}
    />
  );
}
