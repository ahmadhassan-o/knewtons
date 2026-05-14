// Record marks for a class test. Full implementation lives in the
// client component so the marks grid can hold pending edits without
// pinging the server on every keystroke. The bulk save runs through
// classTest.recordResults.
import { gateBranchAccess } from "@/lib/branch-gate";
import { hasPermission } from "@/lib/permissions";
import { ClassTestDetail } from "@/components/branch/class-tests/class-test-detail";

export default async function ClassTestDetailPage({
  params,
}: {
  params: Promise<{ branchId: string; testId: string }>;
}) {
  const { branchId, testId } = await params;
  const { role } = await gateBranchAccess(branchId, "manage_students");

  return (
    <ClassTestDetail
      branchId={branchId}
      testId={testId}
      canManage={hasPermission(role, "manage_students")}
    />
  );
}
