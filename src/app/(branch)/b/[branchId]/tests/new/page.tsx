// Class test creation form. Server gates manage_students; the form
// itself is a client component because everything (subject rows,
// auto-summed total marks) is reactive.
import { gateBranchAccess } from "@/lib/branch-gate";
import { ClassTestNewForm } from "@/components/branch/class-tests/class-test-new-form";

export default async function NewClassTestPage({
  params,
}: {
  params: Promise<{ branchId: string }>;
}) {
  const { branchId } = await params;
  await gateBranchAccess(branchId, "manage_students");
  return <ClassTestNewForm branchId={branchId} />;
}
