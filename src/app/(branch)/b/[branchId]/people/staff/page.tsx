// Staff tab — paginated list with filters. Server-vetted (view_students)
// then handed off to a client component that owns URL-driven filter state.
import { db } from "@/db";
import { gateBranchAccess } from "@/lib/branch-gate";
import { getPeopleTabCounts } from "@/lib/people-counts";
import { hasPermission } from "@/lib/permissions";
import { PeopleHeader } from "@/components/branch/people/people-header";
import { StaffList } from "@/components/branch/people/staff-list";

export default async function BranchStaffPage({
  params,
}: {
  params: Promise<{ branchId: string }>;
}) {
  const { branchId } = await params;
  const { branch, role } = await gateBranchAccess(branchId, "view_students");

  const counts = await getPeopleTabCounts(db, branchId, branch.institutionId);

  return (
    <div>
      <PeopleHeader
        branchId={branchId}
        active="staff"
        studentsCount={counts.students}
        staffCount={counts.staff}
        inquiriesCount={counts.inquiries}
      />
      <StaffList
        branchId={branchId}
        canManage={hasPermission(role, "manage_team")}
      />
    </div>
  );
}
