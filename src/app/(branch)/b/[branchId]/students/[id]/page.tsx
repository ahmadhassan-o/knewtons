// Student profile. Server vets view_students and resolves whether the
// viewer can manage; the client component owns tab state, dialogs, and
// data fetching via tRPC. Test Scores live inside the Academic tab and
// pull from classTest.studentMonthlyAverages.
import { gateBranchAccess } from "@/lib/branch-gate";
import { hasPermission } from "@/lib/permissions";
import { StudentProfile } from "@/components/branch/people/student-profile";

export default async function BranchStudentProfilePage({
  params,
}: {
  params: Promise<{ branchId: string; id: string }>;
}) {
  const { branchId, id } = await params;
  const { role } = await gateBranchAccess(branchId, "view_students");

  return (
    <StudentProfile
      branchId={branchId}
      studentId={id}
      canManage={hasPermission(role, "manage_students")}
    />
  );
}
