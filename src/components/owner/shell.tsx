// Client wrapper around the owner sidebar + header. The (app) layout
// fetches the data server-side and hands it down; this component owns the
// mobile-drawer open/close state because that's purely client UI.
"use client";
import * as React from "react";
import { OwnerSidebar } from "./sidebar";
import { OwnerHeader, type BranchOption } from "./header";
import { MobileNav } from "./mobile-nav";
import type { Role } from "@/lib/permissions";

export function OwnerShell({
  institutionName,
  role,
  branches,
  user,
  membershipCount,
  children,
}: {
  institutionName: string;
  role: Role;
  branches: BranchOption[];
  user: { name: string; email: string };
  membershipCount: number;
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = React.useState(false);

  return (
    <div className="flex min-h-screen bg-background-admin">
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
          branches={branches}
          user={user}
          role={role}
          membershipCount={membershipCount}
          onOpenMobileNav={() => setMobileOpen(true)}
        />
        <main className="flex-1 px-4 py-6 sm:px-6 md:px-8 md:py-8">{children}</main>
      </div>
    </div>
  );
}
