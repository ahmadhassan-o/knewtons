import { BarChart3 } from "lucide-react";
import { ComingSoon } from "@/components/owner/coming-soon";

export default function ReportsPage() {
  return (
    <ComingSoon
      title="Reports"
      description="Branch-level KPIs, defaulter ageing, attendance heatmaps, and exam pass-rate trends."
      phase="Phase F"
      icon={<BarChart3 />}
    />
  );
}
