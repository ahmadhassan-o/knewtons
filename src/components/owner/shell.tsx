// Client wrapper around the owner sidebar + header. The (app) layout
// fetches the data server-side and hands it down; this component owns the
// mobile-drawer open/close state because that's purely client UI.
"use client";
import * as React from "react";
import { OwnerSidebar } from "./sidebar";
import { OwnerHeader } from "./header";
import { MobileNav } from "./mobile-nav";
import { AnnouncementBanner } from "@/components/announcements/announcement-banner";
import { TrialBanner } from "@/components/app/trial-banner";
import type { Role } from "@/lib/permissions";

export function OwnerShell({
  institutionName,
  role,
  user,
  membershipCount,
  trialDaysLeft = null,
  children,
}: {
  institutionName: string;
  role: Role;
  user: { name: string; email: string };
  membershipCount: number;
  trialDaysLeft?: number | null;
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = React.useState(false);

  return (
    <div className="flex min-h-screen flex-col bg-background-admin">
      <TrialBanner daysLeft={trialDaysLeft} />
      <div className="flex flex-1">
        <OwnerSidebar institutionName={institutionName} role={role} />
        <MobileNav
          open={mobileOpen}
          onOpenChange={setMobileOpen}
          institutionName={institutionName}
          role={role}
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <OwnerHeader
            institutionName={institutionName}
            user={user}
            role={role}
            membershipCount={membershipCount}
            onOpenMobileNav={() => setMobileOpen(true)}
          />
          <AnnouncementBanner />
          <main className="flex-1 px-4 py-6 sm:px-6 md:px-8 md:py-8">{children}</main>
        </div>
      </div>
    </div>
  );
}
