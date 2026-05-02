import { HelpCircle } from "lucide-react";
import { ComingSoon } from "@/components/owner/coming-soon";

export default function HelpPage() {
  return (
    <ComingSoon
      title="Help & Documentation"
      description="Onboarding guides, video walkthroughs, and a searchable knowledge base. For now, email hello@knewtons.pk for anything you need."
      icon={<HelpCircle />}
      hint="Coming soon."
    />
  );
}
