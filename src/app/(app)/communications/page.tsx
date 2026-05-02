import { MessageSquare } from "lucide-react";
import { ComingSoon } from "@/components/owner/coming-soon";

export default function CommunicationsPage() {
  return (
    <ComingSoon
      title="Communications"
      description="Auto fee reminders, attendance alerts, and exam result notifications over SMS and WhatsApp."
      phase="Phase E"
      icon={<MessageSquare />}
    />
  );
}
