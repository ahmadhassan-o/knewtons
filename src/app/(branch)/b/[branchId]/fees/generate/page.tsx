import { Receipt } from "lucide-react";
import { ComingSoon } from "@/components/owner/coming-soon";

export default function BranchGenerateVouchersPage() {
  return (
    <ComingSoon
      title="Generate vouchers"
      description="Bulk-create monthly vouchers across classes and sections in seconds. PDF + WhatsApp delivery."
      phase="Phase B"
      icon={<Receipt />}
    />
  );
}
