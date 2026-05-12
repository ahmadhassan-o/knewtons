// Branch shell header. Three slots: breadcrumb (left), branch switcher
// (centre — only for super-users who can cross branches), bell + avatar
// dropdown (right). Branch-scoped roles (branch_admin, accountant, etc.)
// don't see the switcher because they only belong to one branch.
"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import {
  Bell,
  ChevronDown,
  LogOut,
  Menu,
  Building2,
  Check,
  ArrowLeft,
  UserRound,
  Search,
} from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const SECTION_LABELS: Record<string, string> = {
  dashboard: "Dashboard",
  people: "Students",
  fees: "Fees",
  attendance: "Attendance",
  exams: "Exams",
  communications: "Communications",
  reports: "Reports",
  settings: "Settings",
};

export type BranchSwitcherOption = {
  id: string;
  name: string;
  code: string;
  isHeadOffice: boolean;
};

function sectionLabel(pathname: string, branchId: string): string {
  // Strip /b/<branchId> prefix and grab the next segment.
  const stripped = pathname.replace(`/b/${branchId}`, "");
  const seg = stripped.split("/").filter(Boolean)[0] ?? "";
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

export function BranchHeader({
  institutionName,
  branchName,
  branchId,
  user,
  // Super-user only — owners and platform admins can cross branches.
  // For other roles, this is null and the switcher is hidden.
  switcherBranches,
  isSuperUser,
  isBranchSession = false,
  onOpenMobileNav,
}: {
  institutionName: string;
  branchName: string;
  branchId: string;
  user: { name: string; email: string };
  switcherBranches: BranchSwitcherOption[] | null;
  isSuperUser: boolean;
  isBranchSession?: boolean;
  onOpenMobileNav?: () => void;
}) {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const recordBranchSignOut = trpc.branchAuth.recordSignOut.useMutation();

  async function handleSignOut() {
    if (isBranchSession) {
      // Best-effort audit row before the session goes away. Failure is
      // non-fatal — the operator still needs to be signed out.
      try {
        await recordBranchSignOut.mutateAsync();
      } catch {
        // swallow
      }
    }
    await authClient.signOut();
    router.push(isBranchSession ? "/sign-in/branch" : "/sign-in");
    router.refresh();
  }

  // Branch-session display — service users have synthetic name/email
  // that look weird ("Main branch branch" / login@example.com). Replace
  // with a clean "Branch admin" label and a pill identifying the branch.
  const displayName = isBranchSession ? "Branch admin" : user.name;
  const displaySecondary = isBranchSession ? branchName : user.email;

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-gray-100 bg-white px-4 sm:px-6">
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

      <div className="hidden min-w-0 items-center gap-2 text-sm text-muted-foreground lg:flex">
        <span className="truncate font-medium text-foreground" title={institutionName}>
          {institutionName}
        </span>
        <span className="text-tertiary-foreground">/</span>
        <span className="truncate text-foreground/80" title={branchName}>
          {branchName}
        </span>
        <span className="text-tertiary-foreground">/</span>
        <span className="truncate">{sectionLabel(pathname, branchId)}</span>
      </div>

      {/* Branch switcher — only super-users see it. */}
      {isSuperUser && switcherBranches && switcherBranches.length > 1 && (
        <div className="flex items-center">
          <BranchCrossSwitcher
            branches={switcherBranches}
            activeBranchId={branchId}
          />
        </div>
      )}

      <div className="mx-auto hidden w-full max-w-[480px] flex-1 sm:flex">
        <BranchSearchBar />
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
                {isBranchSession ? <Building2 className="size-4" /> : initialsOf(user.name)}
              </span>
              <span className="hidden text-left lg:block">
                <span className="flex items-center gap-1.5">
                  <span className="block truncate text-sm font-medium leading-tight text-foreground">
                    {displayName}
                  </span>
                  {isBranchSession && (
                    <span className="rounded bg-primary-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.12em] text-primary-700">
                      Branch
                    </span>
                  )}
                </span>
                <span className="block truncate text-xs leading-tight text-muted-foreground">
                  {displaySecondary}
                </span>
              </span>
              <ChevronDown className="size-4 text-tertiary-foreground" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="font-normal">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-medium text-foreground">{displayName}</span>
                {isBranchSession && (
                  <span className="rounded bg-primary-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.12em] text-primary-700">
                    Branch
                  </span>
                )}
              </div>
              <div className="truncate text-xs text-muted-foreground">{displaySecondary}</div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {!isBranchSession && (
              <DropdownMenuItem asChild>
                <Link href="/settings/profile">
                  <UserRound className="size-4" /> My profile
                </Link>
              </DropdownMenuItem>
            )}
            {isSuperUser && (
              <DropdownMenuItem asChild>
                <Link href="/dashboard">
                  <ArrowLeft className="size-4" /> Back to overview
                </Link>
              </DropdownMenuItem>
            )}
            {!isBranchSession && <DropdownMenuSeparator />}
            <DropdownMenuItem onClick={handleSignOut}>
              <LogOut className="size-4" /> Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}

function BranchCrossSwitcher({
  branches,
  activeBranchId,
}: {
  branches: BranchSwitcherOption[];
  activeBranchId: string;
}) {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const active = branches.find((b) => b.id === activeBranchId);

  function jumpToBranch(id: string) {
    if (id === activeBranchId) return;
    // Preserve the current segment (e.g. /people, /fees) so switching
    // keeps the user on the same module within the new branch.
    const stripped = pathname.replace(`/b/${activeBranchId}`, "");
    const segment = stripped || "/dashboard";
    router.push(`/b/${id}${segment}`);
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex items-center gap-2 rounded-lg border border-transparent bg-transparent px-2.5 py-1.5 text-sm font-medium text-foreground transition hover:bg-primary-50 hover:text-primary-700",
          )}
        >
          <Building2 className="size-4 text-tertiary-foreground" />
          <span className="max-w-[160px] truncate">{active?.name ?? "Switch branch"}</span>
          <ChevronDown className="size-4 text-tertiary-foreground" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-[240px]">
        <DropdownMenuLabel className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
          Switch branch
        </DropdownMenuLabel>
        <DropdownMenuItem asChild>
          <Link href="/dashboard">
            <ArrowLeft className="size-4 text-tertiary-foreground" />
            <span className="flex-1">Back to overview</span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {branches.map((b) => (
          <DropdownMenuItem key={b.id} onClick={() => jumpToBranch(b.id)}>
            <Building2 className="size-4 text-tertiary-foreground" />
            <span className="flex-1 truncate">{b.name}</span>
            <span className="rounded bg-primary-100 px-1.5 py-0.5 text-[10px] font-semibold text-primary-700">
              {b.code}
            </span>
            {b.id === activeBranchId && <Check className="size-4 text-primary-600" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// Static-looking search trigger. Not wired up yet; visual polish only.
function BranchSearchBar() {
  return (
    <button
      type="button"
      aria-label="Search"
      className="group/search inline-flex h-9 w-full items-center gap-2 rounded-full bg-gray-50 px-3.5 text-sm text-gray-500 ring-1 ring-inset ring-gray-200 transition hover:bg-white hover:ring-gray-300 focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40"
    >
      <Search className="size-4 shrink-0 text-gray-400" />
      <span className="flex-1 truncate text-left">Search students, classes, vouchers…</span>
      <kbd className="hidden h-5 items-center rounded border border-gray-200 bg-white px-1.5 text-[10px] font-medium text-gray-500 sm:inline-flex">
        /
      </kbd>
    </button>
  );
}
