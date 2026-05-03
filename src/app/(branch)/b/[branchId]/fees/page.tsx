import { Receipt } from "lucide-react";
import { ComingSoon } from "@/components/owner/coming-soon";

export default function BranchFeesPage() {
  return (
    <ComingSoon
      title="Fees & Vouchers"
      description="The Pakistani fee voucher engine — multi-copy printing, KuickPay PSIDs, late fees, defaulter dashboard."
      phase="Phase B"
      icon={<Receipt />}
    />
  );
}
