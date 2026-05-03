import { Users } from "lucide-react";
import { ComingSoon } from "@/components/owner/coming-soon";

export default function BranchPeoplePage() {
  return (
    <ComingSoon
      title="People"
      description="Manage students, parents, and staff. Bulk-import, contact info, branch + class assignment."
      phase="Phase A — coming next"
      icon={<Users />}
    />
  );
}
