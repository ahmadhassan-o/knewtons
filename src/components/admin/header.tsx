// Admin top bar. White surface, soft bottom border. Centered search trigger,
// notification bell with red dot indicator, initials-avatar dropdown.
"use client";
import { useRouter } from "next/navigation";
import { Bell, LogOut, Search, UserRound, ChevronDown } from "lucide-react";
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

export function AdminHeader({ userName, userEmail }: { userName: string; userEmail: string }) {
  const router = useRouter();
  async function handleSignOut() {
    await authClient.signOut();
    router.push("/sign-in");
    router.refresh();
  }
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-gray-100 bg-white px-6 sm:px-8">
      <span className="hidden text-sm text-muted-foreground lg:inline">
        Knewtons control panel
      </span>
      <div className="mx-auto hidden w-full max-w-[480px] flex-1 sm:flex">
        <AdminSearchBar />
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
                {initialsOf(userName)}
              </span>
              <span className="hidden text-left sm:block">
                <span className="block text-sm font-medium leading-tight text-foreground">
                  {userName}
                </span>
                <span className="block text-xs leading-tight text-muted-foreground">
                  {userEmail}
                </span>
              </span>
              <ChevronDown className="size-4 text-tertiary-foreground" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="font-normal">
              <div className="text-sm font-medium text-foreground">{userName}</div>
              <div className="text-xs text-muted-foreground">{userEmail}</div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem disabled>
              <UserRound className="size-4" /> My profile
            </DropdownMenuItem>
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

function AdminSearchBar() {
  return (
    <button
      type="button"
      aria-label="Search"
      className="group/search inline-flex h-9 w-full items-center gap-2 rounded-full bg-gray-50 px-3.5 text-sm text-gray-500 ring-1 ring-inset ring-gray-200 transition hover:bg-white hover:ring-gray-300 focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40"
    >
      <Search className="size-4 shrink-0 text-gray-400" />
      <span className="flex-1 truncate text-left">Search tenants, users, plans…</span>
      <kbd className="hidden h-5 items-center rounded border border-gray-200 bg-white px-1.5 text-[10px] font-medium text-gray-500 sm:inline-flex">
        /
      </kbd>
    </button>
  );
}
