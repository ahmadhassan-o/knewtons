// Admin top bar. Settings icon + user dropdown (initials avatar → My profile,
// Sign out). White background, subtle bottom border. Sign-out is async so the
// component is client-side.
"use client";
import { useRouter } from "next/navigation";
import { LogOut, Settings, UserRound, ChevronDown } from "lucide-react";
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
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() ?? "")
    .join("") || "?";
}

export function AdminHeader({ userName, userEmail }: { userName: string; userEmail: string }) {
  const router = useRouter();
  async function handleSignOut() {
    await authClient.signOut();
    router.push("/sign-in");
    router.refresh();
  }
  return (
    <header className="flex h-16 items-center justify-between border-b border-border bg-background px-8">
      <span className="text-sm text-muted-foreground">Knewtons control panel</span>
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" aria-label="Settings">
          <Settings className="size-4 text-slate-600" />
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex items-center gap-2 rounded-full px-1.5 py-1 transition hover:bg-muted"
            >
              <span className="grid size-8 place-items-center rounded-full bg-primary-100 text-xs font-semibold text-primary-700">
                {initialsOf(userName)}
              </span>
              <span className="hidden text-left sm:block">
                <span className="block text-sm font-medium leading-tight text-slate-900">
                  {userName}
                </span>
                <span className="block text-xs leading-tight text-muted-foreground">
                  {userEmail}
                </span>
              </span>
              <ChevronDown className="size-4 text-slate-500" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="font-normal">
              <div className="text-sm font-medium text-slate-900">{userName}</div>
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
