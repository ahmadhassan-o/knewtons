// Marking page for a single section/date. The grid is fully client —
// optimistic flips on every chip click. Server gates view_attendance;
// editability is enforced by the router (locked sessions throw on
// markStudent / bulkMark).
import { gateBranchAccess } from "@/lib/branch-gate";
import { hasPermission } from "@/lib/permissions";
import { MarkingGrid } from "@/components/branch/attendance/marking-grid";

export default async function MarkSessionPage({
  params,
}: {
  params: Promise<{ branchId: string; sessionId: string }>;
}) {
  const { branchId, sessionId } = await params;
  const { role } = await gateBranchAccess(branchId, "view_attendance");

  return (
    <MarkingGrid
      branchId={branchId}
      sessionId={sessionId}
      canMark={hasPermission(role, "manage_attendance")}
      canUnlock={hasPermission(role, "manage_branches")}
    />
  );
}
