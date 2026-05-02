// Branch switcher dropdown for the owner header. State lives in ?branch=
// in the URL — picking a branch updates the search param via router.replace,
// so the back button gets a real history entry per change AND the param
// survives navigations as long as our sidebar Links forward it (they do).
"use client";
import * as React from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { Building2, Check, ChevronDown, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export type BranchOption = {
  id: string;
  name: string;
  code: string;
  isHeadOffice: boolean;
};

const ALL = "all" as const;

export function BranchSwitcher({
  branches,
  className,
}: {
  branches: BranchOption[];
  className?: string;
}) {
  const router = useRouter();
  const pathname = usePathname() ?? "/";
  const searchParams = useSearchParams();
  const current = searchParams?.get("branch") ?? ALL;

  const selected =
    current === ALL ? null : branches.find((b) => b.id === current) ?? null;
  // If the URL points at a branch we no longer have (deactivated, deleted),
  // we silently treat it as "all" — better than rendering an empty trigger.
  const display = selected?.name ?? "All branches";

  function pick(value: string) {
    const next = new URLSearchParams(searchParams?.toString() ?? "");
    if (value === ALL) next.delete("branch");
    else next.set("branch", value);
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname);
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex items-center gap-2 rounded-lg border border-transparent bg-transparent px-2.5 py-1.5 text-sm font-medium text-foreground transition hover:bg-primary-50 hover:text-primary-700",
            className,
          )}
        >
          <Building2 className="size-4 text-tertiary-foreground" />
          <span className="hidden max-w-[160px] truncate sm:inline">{display}</span>
          <ChevronDown className="size-4 text-tertiary-foreground" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-[220px]">
        <DropdownMenuLabel className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
          Branch context
        </DropdownMenuLabel>
        <DropdownMenuItem onClick={() => pick(ALL)}>
          <Star className="size-4 text-accent" />
          <span className="flex-1">All branches</span>
          {current === ALL && <Check className="size-4 text-primary-600" />}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {branches.length === 0 ? (
          <div className="px-2 py-1.5 text-xs text-muted-foreground">
            No active branches
          </div>
        ) : (
          branches.map((b) => (
            <DropdownMenuItem key={b.id} onClick={() => pick(b.id)}>
              <Building2 className="size-4 text-tertiary-foreground" />
              <span className="flex-1 truncate">{b.name}</span>
              <span className="rounded bg-primary-100 px-1.5 py-0.5 text-[10px] font-semibold text-primary-700">
                {b.code}
              </span>
              {current === b.id && <Check className="size-4 text-primary-600" />}
            </DropdownMenuItem>
          ))
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
