// Mobile-only sidebar drawer. Wraps the same OwnerSidebar component the
// desktop renders, just slid in from the left via Radix Dialog. We don't
// have a full Sheet primitive yet — the dialog handles overlay, focus
// trapping, and ESC-to-close, so styling it as a side panel is enough.
"use client";
import * as React from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { X } from "lucide-react";
import { OwnerSidebar } from "./sidebar";
import type { Role } from "@/lib/permissions";

export function MobileNav({
  open,
  onOpenChange,
  institutionName,
  role,
  tenantLogoUrl = null,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  institutionName: string;
  role: Role;
  tenantLogoUrl?: string | null;
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay
          className="fixed inset-0 z-40 bg-black/30 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0"
        />
        <DialogPrimitive.Content
          className="fixed inset-y-0 left-0 z-50 flex w-[260px] flex-col bg-card shadow-2xl outline-none data-open:animate-in data-open:slide-in-from-left data-closed:animate-out data-closed:slide-out-to-left"
        >
          <DialogPrimitive.Title className="sr-only">Navigation</DialogPrimitive.Title>
          <DialogPrimitive.Close
            className="absolute right-2 top-2 z-20 grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-primary-50"
            aria-label="Close navigation"
          >
            <X className="size-4" />
          </DialogPrimitive.Close>
          <OwnerSidebar
            institutionName={institutionName}
            role={role}
            variant="drawer"
            onNavigate={() => onOpenChange(false)}
            tenantLogoUrl={tenantLogoUrl}
          />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
