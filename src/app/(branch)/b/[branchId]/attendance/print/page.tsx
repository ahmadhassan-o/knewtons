// Print register page. Renders a traditional column-per-day register
// for a section. Server gates view_attendance; the actual register is
// a client component so it can call window.print() once data lands.
import { gateBranchAccess } from "@/lib/branch-gate";
import { PrintRegister } from "@/components/branch/attendance/print-register";

type Props = {
  params: Promise<{ branchId: string }>;
  searchParams: Promise<{
    sectionId?: string;
    from?: string;
    to?: string;
  }>;
};

export default async function PrintRegisterPage({
  params,
  searchParams,
}: Props) {
  const { branchId } = await params;
  const { sectionId, from, to } = await searchParams;
  await gateBranchAccess(branchId, "view_attendance");

  return (
    <PrintRegister
      branchId={branchId}
      sectionId={sectionId ?? ""}
      fromDate={from ?? ""}
      toDate={to ?? ""}
    />
  );
}
