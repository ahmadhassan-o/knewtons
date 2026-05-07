// Communications hub for a branch. Tabs are URL-driven so external
// links (e.g. from the dashboard "send a message" CTA) can deep-link.
import { gateBranchAccess } from "@/lib/branch-gate";
import { hasPermission } from "@/lib/permissions";
import { CommunicationsHub } from "@/components/branch/communications/communications-hub";

type Props = {
  params: Promise<{ branchId: string }>;
  searchParams: Promise<{ tab?: string }>;
};

export default async function BranchCommunicationsPage({
  params,
  searchParams,
}: Props) {
  const { branchId } = await params;
  const { tab } = await searchParams;
  const { role } = await gateBranchAccess(branchId, "manage_communications");

  return (
    <CommunicationsHub
      branchId={branchId}
      initialTab={tab ?? "send"}
      canManage={hasPermission(role, "manage_communications")}
    />
  );
}
