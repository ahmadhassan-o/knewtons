// Right-side gradient spotlight for the branch dashboard. Pure
// server-driven: takes pre-fetched counts and renders them. No tRPC dep —
// the branch dashboard page already loads everything it needs.
import { SpotlightPanel } from "@/components/ui/spotlight-panel";

export function BranchSpotlight({
  branchName,
  totalActiveStaff,
  branchClassCount,
  totalStudents = 0,
  thisMonthCollectionLabel = "Rs 0",
}: {
  branchName: string;
  totalActiveStaff: number;
  branchClassCount: number;
  totalStudents?: number;
  thisMonthCollectionLabel?: string;
}) {
  return (
    <SpotlightPanel
      eyebrow="Branch overview"
      primaryLabel={`${branchName} · this month`}
      primaryValue={thisMonthCollectionLabel}
      primarySubtitle="Live updates land when fees module ships."
      stats={[
        {
          label: "Students",
          value: totalStudents.toLocaleString(),
          hint: "enrolled in this branch",
        },
        {
          label: "Staff",
          value: totalActiveStaff.toLocaleString(),
          hint: "active in this branch",
        },
        {
          label: "Classes",
          value: branchClassCount.toLocaleString(),
          hint: "currently configured",
        },
        {
          label: "Vouchers",
          value: "0",
          hint: "pending payment",
        },
      ]}
    />
  );
}
