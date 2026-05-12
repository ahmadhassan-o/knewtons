// Client wrapper for the branch shell — sidebar + header + main. The
// branch layout (server component) fetches branch + access info and hands
// it down; this component owns the mobile-drawer open/close state.
"use client";
import * as React from "react";
import { BranchSidebar } from "./sidebar";
import { BranchHeader, type BranchSwitcherOption } from "./header";
import { BranchMobileNav } from "./mobile-nav";
import { AnnouncementBanner } from "@/components/announcements/announcement-banner";
import { TrialBanner } from "@/components/app/trial-banner";
import { BrandingTheme } from "@/components/app/branding-theme";
import type { TenantBranding } from "@/components/owner/shell";
import type { Role } from "@/lib/permissions";

export function BranchShell({
  institutionName,
  branchName,
  branchId,
  role,
  user,
  switcherBranches,
  isSuperUser,
  isBranchSession = false,
  trialDaysLeft = null,
  branding,
  children,
}: {
  institutionName: string;
  branchName: string;
  branchId: string;
  role: Role;
  user: { name: string; email: string };
  switcherBranches: BranchSwitcherOption[] | null;
  isSuperUser: boolean;
  isBranchSession?: boolean;
  trialDaysLeft?: number | null;
  branding?: TenantBranding;
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = React.useState(false);

  return (
    <div className="flex min-h-screen flex-col bg-background-admin">
      <BrandingTheme
        primary={branding?.primary ?? null}
        accent={branding?.accent ?? null}
      />
      <TrialBanner daysLeft={trialDaysLeft} />
      <div className="flex flex-1">
        <BranchSidebar
          institutionName={institutionName}
          branchName={branchName}
          branchId={branchId}
          role={role}
          tenantLogoUrl={branding?.logoUrl ?? null}
        />
        <BranchMobileNav
          open={mobileOpen}
          onOpenChange={setMobileOpen}
          institutionName={institutionName}
          branchName={branchName}
          branchId={branchId}
          role={role}
          tenantLogoUrl={branding?.logoUrl ?? null}
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <BranchHeader
            institutionName={institutionName}
            branchName={branchName}
            branchId={branchId}
            user={user}
            switcherBranches={switcherBranches}
            isSuperUser={isSuperUser}
            isBranchSession={isBranchSession}
            onOpenMobileNav={() => setMobileOpen(true)}
          />
          <AnnouncementBanner />
          <main className="flex-1 px-4 py-6 sm:px-6 md:px-8 md:py-8">{children}</main>
        </div>
      </div>
    </div>
  );
}
