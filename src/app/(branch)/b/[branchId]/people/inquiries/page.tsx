// Inquiries tab — admission funnel kanban + table. Server vets
// view_students; the client component owns view state and dialogs.
import { db } from "@/db";
import { gateBranchAccess } from "@/lib/branch-gate";
import { getPeopleTabCounts } from "@/lib/people-counts";
import { hasPermission } from "@/lib/permissions";
import { PeopleHeader } from "@/components/branch/people/people-header";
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
      <PeopleHeader
        branchId={branchId}
        active="inquiries"
        studentsCount={counts.students}
        staffCount={counts.staff}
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
