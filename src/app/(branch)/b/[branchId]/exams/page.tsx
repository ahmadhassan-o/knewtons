import { GraduationCap } from "lucide-react";
import { ComingSoon } from "@/components/owner/coming-soon";

export default function BranchExamsPage() {
  return (
    <ComingSoon
      title="Exams & Results"
      description="Annual, term-with-final, semester, continuous — all schemes built in. IBCC + HEC GPA result cards."
      phase="Phase D"
      icon={<GraduationCap />}
    />
  );
}
