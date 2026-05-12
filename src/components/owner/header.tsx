// Owner top header — institution-wide. Two slots: breadcrumb (left), bell +
// avatar dropdown (right). The branch switcher used to live in the centre;
// it's gone now because owners go to a branch by clicking through /branches,
// not by flipping a dropdown.
"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import {
  Bell,
  ChevronDown,
  LogOut,
  Menu,
  Building,
  GitBranch,
  UserRound,
  ArrowLeftRight,
  Search,
} from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { hasPermission, type Role } from "@/lib/permissions";

// Pretty label per top-level segment. Anything not listed falls through to
// title-case of the segment itself.
const SECTION_LABELS: Record<string, string> = {
  dashboard: "Dashboard",
  branches: "Branches",
  settings: "Settings",
  help: "Help",
};

function sectionLabel(pathname: string): string {
  const seg = pathname.split("/").filter(Boolean)[0] ?? "";
  return SECTION_LABELS[seg] ?? (seg ? seg[0].toUpperCase() + seg.slice(1) : "");
}

function initialsOf(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() ?? "")
      .join("") || "?"
  );
}

export function OwnerHeader({
  institutionName,
  user,
  role,
  membershipCount,
  onOpenMobileNav,
}: {
  institutionName: string;
  user: { name: string; email: string };
  role: Role;
  /** How many institutions this user is an active member of. Drives the
      "Switch institution" item visibility. */
  membershipCount: number;
  onOpenMobileNav?: () => void;
}) {
  const router = useRouter();
  const pathname = usePathname() ?? "/";

  async function handleSignOut() {
    await authClient.signOut();
    router.push("/sign-in");
    router.refresh();
  }

  const canManageInst = hasPermission(role, "manage_institution");
  const canManageBranches = hasPermission(role, "manage_branches");

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-gray-100 bg-white px-4 sm:px-6">
      {/* Mobile drawer trigger — desktop hides it. */}
      {onOpenMobileNav && (
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onOpenMobileNav}
          aria-label="Open navigation"
          className="md:hidden"
        >
          <Menu className="size-4" />
        </Button>
      )}

      <div className="hidden min-w-0 items-center gap-2 text-sm text-muted-foreground md:flex">
        <span className="truncate font-medium text-foreground" title={institutionName}>
          {institutionName}
        </span>
        <span className="text-tertiary-foreground">/</span>
        <span className="truncate">{sectionLabel(pathname)}</span>
      </div>

      <div className="mx-auto hidden w-full max-w-[480px] flex-1 sm:flex">
        <SearchBar />
      </div>

      <div className="ml-auto flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Notifications"
          className="relative"
        >
          <Bell className="size-4" />
          <span
            aria-hidden
            className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-red-500 ring-2 ring-white"
          />
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex items-center gap-2 rounded-full px-1.5 py-1 transition hover:bg-gray-50"
            >
              <span className="grid size-8 place-items-center rounded-full bg-primary-100 text-xs font-semibold text-primary-700 ring-1 ring-inset ring-primary-200">
                {initialsOf(user.name)}
              </span>
              <span className="hidden text-left lg:block">
                <span className="block truncate text-sm font-medium leading-tight text-foreground">
                  {user.name}
                </span>
                <span className="block truncate text-xs leading-tight text-muted-foreground">
                  {user.email}
                </span>
              </span>
              <ChevronDown className="size-4 text-tertiary-foreground" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="font-normal">
              <div className="text-sm font-medium text-foreground">{user.name}</div>
              <div className="truncate text-xs text-muted-foreground">{user.email}</div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/settings/profile">
                <UserRound className="size-4" /> My profile
              </Link>
            </DropdownMenuItem>
            {canManageBranches && (
              <DropdownMenuItem asChild>
                <Link href="/branches">
                  <GitBranch className="size-4" /> Manage branches
                </Link>
              </DropdownMenuItem>
            )}
            {canManageInst && (
              <DropdownMenuItem asChild>
                <Link href="/settings/institution">
                  <Building className="size-4" /> Institution settings
                </Link>
              </DropdownMenuItem>
            )}
            {membershipCount > 1 && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem disabled>
                  <ArrowLeftRight className="size-4" /> Switch institution
                </DropdownMenuItem>
              </>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={handleSignOut}>
              <LogOut className="size-4" /> Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}

// Static-looking search trigger. Not wired up yet — global search lands
// later; for now it's purely visual polish so the header reads complete.
function SearchBar() {
  return (
    <button
      type="button"
      aria-label="Search"
      className="group/search inline-flex h-9 w-full items-center gap-2 rounded-full bg-gray-50 px-3.5 text-sm text-gray-500 ring-1 ring-inset ring-gray-200 transition hover:bg-white hover:ring-gray-300 focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40"
    >
      <Search className="size-4 shrink-0 text-gray-400" />
      <span className="flex-1 truncate text-left">Search students, branches, fees…</span>
      <kbd className="hidden h-5 items-center rounded border border-gray-200 bg-white px-1.5 text-[10px] font-medium text-gray-500 sm:inline-flex">
        /
      </kbd>
    </button>
  );
}
