// Staff — top-level branch route. Single page (no tabs); the staff list
// component renders its own header with action buttons. Server vets
// view_students because the same permission gates both staff + student
// reading; mutations are gated separately on manage_team.
import { gateBranchAccess } from "@/lib/branch-gate";
import { hasPermission } from "@/lib/permissions";
import { StaffList } from "@/components/branch/people/staff-list";

export default async function BranchStaffPage({
  params,
}: {
  params: Promise<{ branchId: string }>;
}) {
  const { branchId } = await params;
  const { role } = await gateBranchAccess(branchId, "view_students");

  return (
    <div>
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
          Staff
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Teachers, admins, and support staff at this branch.
        </p>
      </header>
      <StaffList
        branchId={branchId}
        canManage={hasPermission(role, "manage_team")}
      />
    </div>
  );
}
