import { Settings } from "lucide-react";
import { ComingSoon } from "@/components/owner/coming-soon";

export default function BranchSettingsPage() {
  return (
    <ComingSoon
      title="Branch settings"
      description="Branch-specific configuration — classes, sections, fee structure, contact info."
      phase="Phase 7e — coming next"
      icon={<Settings />}
    />
  );
}
