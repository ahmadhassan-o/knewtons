import { CalendarCheck } from "lucide-react";
import { ComingSoon } from "@/components/owner/coming-soon";

export default function AttendancePage() {
  return (
    <ComingSoon
      title="Attendance"
      description="Daily section-wise attendance with WhatsApp absentee alerts to parents."
      phase="Phase C"
      icon={<CalendarCheck />}
    />
  );
}
