// Read-only view dialog for an existing announcement. Owners use this
// to inspect the full body and acknowledgement stats from the list row.
"use client";
import * as React from "react";
import { format } from "date-fns";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const PRIORITY_TINTS: Record<string, string> = {
  low: "bg-background-subtle text-muted-foreground ring-border-soft",
  normal: "bg-info-bg text-info-fg ring-info/20",
  high: "bg-warning-bg text-warning-fg ring-warning/20",
  urgent: "bg-danger-bg text-danger-fg ring-danger/20",
};

export function AnnouncementViewDialog({
  open,
  onOpenChange,
  announcementId,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  announcementId: string;
}) {
  const list = trpc.announcement.listForOwner.useQuery();
  const stats = trpc.announcement.getAcknowledgementStats.useQuery(
    { announcementId },
    { enabled: open },
  );
  const a = list.data?.find((row) => row.id === announcementId);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{a?.title ?? "Announcement"}</DialogTitle>
        </DialogHeader>

        {!a ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Loading…
          </p>
        ) : (
          <div className="grid gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ring-1 ring-inset",
                  PRIORITY_TINTS[a.priority],
                )}
              >
                {a.priority}
              </span>
              <span className="text-xs text-muted-foreground">
                Published {format(a.publishedAt, "MMM d, yyyy")}
              </span>
              {a.expiresAt && (
                <span className="text-xs text-muted-foreground">
                  · Expires {format(a.expiresAt, "MMM d, yyyy")}
                </span>
              )}
              {!a.isActive && (
                <span className="rounded-full bg-background-subtle px-1.5 py-0.5 text-[10px] uppercase text-muted-foreground">
                  Inactive
                </span>
              )}
            </div>

            <p className="whitespace-pre-wrap text-sm text-foreground">
              {a.body}
            </p>

            <div className="grid gap-3 rounded-lg border border-border-soft bg-background-subtle p-3 text-xs text-muted-foreground sm:grid-cols-2">
              <div>
                <p className="font-semibold uppercase tracking-[0.12em]">
                  Target
                </p>
                <p className="mt-1">
                  {a.targetBranches.length === 0
                    ? "All branches"
                    : `${a.targetBranches.length} branch${a.targetBranches.length > 1 ? "es" : ""}`}{" "}
                  ·{" "}
                  {a.targetRoles.length === 0
                    ? "All roles"
                    : `${a.targetRoles.length} role${a.targetRoles.length > 1 ? "s" : ""}`}
                </p>
              </div>
              <div>
                <p className="font-semibold uppercase tracking-[0.12em]">
                  Acknowledgements
                </p>
                <p className="mt-1">
                  {stats.data
                    ? `${stats.data.acknowledgedCount} of ${stats.data.targetCount} (${stats.data.percentage}%)`
                    : "—"}
                </p>
              </div>
            </div>
          </div>
        )}

        <DialogFooter className="-mx-5 -mb-5 border-t border-border-soft px-5 py-3">
          <Button variant="action" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
