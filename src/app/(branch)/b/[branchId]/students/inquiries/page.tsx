// Students — Inquiries tab. Sibling route to the Active students list.
// Server vets view_students; the client component owns kanban / table
// state and dialogs.
import { db } from "@/db";
import { gateBranchAccess } from "@/lib/branch-gate";
import { getPeopleTabCounts } from "@/lib/people-counts";
import { hasPermission } from "@/lib/permissions";
import { StudentsTabHeader } from "@/components/branch/people/students-tab-header";
import { InquiryList } from "@/components/branch/people/inquiry-list";

export default async function BranchInquiriesPage({
  params,
}: {
  params: Promise<{ branchId: string }>;
}) {
  const { branchId } = await params;
  const { branch, role, userId } = await gateBranchAccess(
    branchId,
    "view_students",
  );

  const counts = await getPeopleTabCounts(db, branchId, branch.institutionId);

  return (
    <div>
      <StudentsTabHeader
        branchId={branchId}
        active="inquiries"
        studentsCount={counts.students}
        inquiriesCount={counts.inquiries}
      />
      <InquiryList
        branchId={branchId}
        canManage={hasPermission(role, "manage_students")}
        currentUserId={userId}
      />
    </div>
  );
}
