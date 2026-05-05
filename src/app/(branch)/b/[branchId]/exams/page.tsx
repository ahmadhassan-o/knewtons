// Exams hub for a branch. Tabs are URL-driven so external links / the
// branch dashboard can deep-link straight to a specific tab.
import { gateBranchAccess } from "@/lib/branch-gate";
import { hasPermission } from "@/lib/permissions";
import { ExamsHub } from "@/components/branch/exams/exams-hub";

type Props = {
  params: Promise<{ branchId: string }>;
  searchParams: Promise<{ tab?: string }>;
};

export default async function BranchExamsPage({
  params,
  searchParams,
}: Props) {
  const { branchId } = await params;
  const { tab } = await searchParams;
  const { role } = await gateBranchAccess(branchId, "view_exams");

  return (
    <ExamsHub
      branchId={branchId}
      initialTab={tab ?? "active"}
      canManage={hasPermission(role, "manage_exams")}
    />
  );
}
