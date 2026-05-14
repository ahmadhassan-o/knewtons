// Students — Active tab. The Inquiries tab is a sibling route at
// /b/<branchId>/students/inquiries; this page renders the unified tab
// header and the existing student list. Server vets view_students.
import { db } from "@/db";
import { gateBranchAccess } from "@/lib/branch-gate";
import { getPeopleTabCounts } from "@/lib/people-counts";
import { hasPermission } from "@/lib/permissions";
import { StudentsTabHeader } from "@/components/branch/people/students-tab-header";
import { StudentList } from "@/components/branch/people/student-list";
import { CapacityBanner } from "@/components/branch/students/capacity-banner";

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
      <StudentsTabHeader
        branchId={branchId}
        active="active"
        studentsCount={counts.students}
        inquiriesCount={counts.inquiries}
      />
      {/* Plan-limit gauge (data via branch.studentLimitInfo) plus a
          direct link to /students/import. */}
      <div className="mb-4">
        <CapacityBanner branchId={branchId} />
      </div>
      <StudentList
        branchId={branchId}
        canManage={hasPermission(role, "manage_students")}
      />
    </div>
  );
}
