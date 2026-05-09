// Archive of soft-deleted students for a single branch. Server-vetted
// on view_students; the list itself runs through tRPC with
// deletedOnly=true. Restoration runs through student.restore.
import { gateBranchAccess } from "@/lib/branch-gate";
import { hasPermission } from "@/lib/permissions";
import { StudentsArchive } from "@/components/branch/people/students-archive";

export default async function StudentsArchivePage({
  params,
}: {
  params: Promise<{ branchId: string }>;
}) {
  const { branchId } = await params;
  const { role } = await gateBranchAccess(branchId, "view_students");

  return (
    <StudentsArchive
      branchId={branchId}
      canManage={hasPermission(role, "manage_students")}
    />
  );
}
