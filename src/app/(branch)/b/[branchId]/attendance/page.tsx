// Attendance hub for a branch. Server vets view_attendance; the client
// component owns tab state via the URL query string so a "Reports" link
// from elsewhere can deep-link straight to that tab.
import { gateBranchAccess } from "@/lib/branch-gate";
import { hasPermission } from "@/lib/permissions";
import { AttendanceHub } from "@/components/branch/attendance/attendance-hub";

type Props = {
  params: Promise<{ branchId: string }>;
  searchParams: Promise<{ tab?: string }>;
};

export default async function BranchAttendancePage({
  params,
  searchParams,
}: Props) {
  const { branchId } = await params;
  const { tab } = await searchParams;
  const { role } = await gateBranchAccess(branchId, "view_attendance");

  return (
    <AttendanceHub
      branchId={branchId}
      initialTab={tab ?? "today"}
      canMark={hasPermission(role, "manage_attendance")}
      canManageDevices={hasPermission(role, "manage_branches")}
    />
  );
}
