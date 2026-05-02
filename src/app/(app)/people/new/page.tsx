import { UserPlus } from "lucide-react";
import { ComingSoon } from "@/components/owner/coming-soon";

export default function NewPersonPage() {
  return (
    <ComingSoon
      title="Add a student"
      description="The admission flow lands with the People module — bulk paste, single-form, or CSV import."
      phase="Phase A — coming next"
      icon={<UserPlus />}
    />
  );
}
