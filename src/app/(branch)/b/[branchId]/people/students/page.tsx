// Students tab — paginated list with filters. Server-vetted (view_students)
// then handed off to a client component that owns URL-driven filter +
// pagination state and bulk-select.
import { db } from "@/db";
import { gateBranchAccess } from "@/lib/branch-gate";
import { getPeopleTabCounts } from "@/lib/people-counts";
import { hasPermission } from "@/lib/permissions";
import { PeopleHeader } from "@/components/branch/people/people-header";
import { StudentList } from "@/components/branch/people/student-list";

export default async function BranchStudentsPage({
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
        active="students"
        studentsCount={counts.students}
        staffCount={counts.staff}
        inquiriesCount={counts.inquiries}
      />
      <StudentList
        branchId={branchId}
        canManage={hasPermission(role, "manage_students")}
      />
    </div>
  );
}
