"use client";
import Link from "next/link";
import {
  BookOpen,
  Receipt,
  MessageSquare,
  ChevronRight,
} from "lucide-react";
import { SettingsSection } from "@/components/owner/settings/section";

export function QuickLinksCard({ branchId }: { branchId: string }) {
  const links = [
    {
      href: `/b/${branchId}/settings/classes`,
      title: "Manage classes",
      description: "Add classes, sections, and class teachers.",
      icon: <BookOpen className="size-5" />,
    },
    {
      href: `/b/${branchId}/fees`,
      title: "Fee structure",
      description: "Set up fee templates and apply them to classes.",
      icon: <Receipt className="size-5" />,
    },
    {
      href: `/b/${branchId}/communications`,
      title: "Communications",
      description: "Announcements, message templates, and automation.",
      icon: <MessageSquare className="size-5" />,
    },
  ];

  return (
    <SettingsSection
      title="Quick links"
      description="Shortcuts to related branch admin pages."
    >
      <ul className="grid gap-2">
        {links.map((l) => (
          <li key={l.href}>
            <Link
              href={l.href}
              className="group flex items-center gap-3 rounded-xl border border-border-soft bg-card px-4 py-3 transition-colors hover:border-primary-300 hover:bg-primary-50/40"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary-100 text-primary-700">
                {l.icon}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-foreground">
                  {l.title}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {l.description}
                </span>
              </span>
              <ChevronRight className="size-4 text-tertiary-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary-700" />
            </Link>
          </li>
        ))}
      </ul>
    </SettingsSection>
  );
}
