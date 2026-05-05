// Announcement management — list + create dialog. Each row shows the
// acknowledgement percentage by hitting getAcknowledgementStats once
// per announcement (cheap, the count of announcements per institution
// is small).
"use client";
import * as React from "react";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  Plus,
  Megaphone,
  MoreHorizontal,
  PowerOff,
  Eye,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { AnnouncementDialog } from "./announcement-dialog";
import { AnnouncementViewDialog } from "./announcement-view-dialog";

const PRIORITY_TINTS: Record<string, string> = {
  low: "bg-background-subtle text-muted-foreground ring-border-soft",
  normal: "bg-info-bg text-info-fg ring-info/20",
  high: "bg-warning-bg text-warning-fg ring-warning/20",
  urgent: "bg-danger-bg text-danger-fg ring-danger/20",
};

export function AnnouncementsList() {
  const utils = trpc.useUtils();
  const list = trpc.announcement.listForOwner.useQuery();
  const deactivate = trpc.announcement.deactivate.useMutation();

  const [createOpen, setCreateOpen] = React.useState(false);
  const [viewing, setViewing] = React.useState<string | null>(null);

  async function refresh() {
    await utils.announcement.listForOwner.invalidate();
  }

  async function onDeactivate(id: string) {
    try {
      await deactivate.mutateAsync({ id });
      toast.success("Announcement deactivated.");
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not deactivate.");
    }
  }

  return (
    <div>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Announcements
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Reach all your branches at once.
          </p>
        </div>
        <Button variant="action" onClick={() => setCreateOpen(true)}>
          <Plus className="size-4" /> New announcement
        </Button>
      </header>

      {list.isLoading ? (
        <div className="mt-5">
          <Skeleton className="h-32 rounded-xl" />
        </div>
      ) : !list.data || list.data.length === 0 ? (
        <div className="mt-5 rounded-xl border border-dashed border-border-soft bg-card p-10 text-center">
          <Megaphone className="mx-auto size-8 text-tertiary-foreground" />
          <h2 className="mt-3 text-base font-semibold text-foreground">
            No announcements yet
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Reach all your branches at once.
          </p>
          <Button
            variant="action"
            className="mt-4"
            onClick={() => setCreateOpen(true)}
          >
            <Plus className="size-4" /> New announcement
          </Button>
        </div>
      ) : (
        <section className="mt-5 overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border-soft bg-background-subtle text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                <tr>
                  <th className="px-5 py-3 text-left font-semibold">Title</th>
                  <th className="px-3 py-3 text-left font-semibold">Priority</th>
                  <th className="px-3 py-3 text-left font-semibold">Target</th>
                  <th className="px-3 py-3 text-left font-semibold">
                    Acknowledged
                  </th>
                  <th className="px-3 py-3 text-left font-semibold">Created</th>
                  <th className="px-5 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {list.data.map((a) => {
                  const target =
                    a.targetBranches.length === 0 && a.targetRoles.length === 0
                      ? "All branches · All roles"
                      : [
                          a.targetBranches.length > 0
                            ? `${a.targetBranches.length} branch${a.targetBranches.length > 1 ? "es" : ""}`
                            : "All branches",
                          a.targetRoles.length > 0
                            ? `${a.targetRoles.length} role${a.targetRoles.length > 1 ? "s" : ""}`
                            : "All roles",
                        ].join(" · ");

                  return (
                    <tr
                      key={a.id}
                      className={cn(
                        "border-b border-border-soft last:border-b-0 transition hover:bg-primary-50/40",
                        !a.isActive && "opacity-60",
                      )}
                    >
                      <td className="px-5 py-3 align-top">
                        <button
                          onClick={() => setViewing(a.id)}
                          className="text-left font-medium text-foreground hover:text-primary-700 hover:underline"
                        >
                          {a.title}
                        </button>
                        {!a.isActive && (
                          <span className="ml-2 rounded-full bg-background-subtle px-1.5 py-0.5 text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                            Inactive
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 align-top">
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ring-1 ring-inset",
                            PRIORITY_TINTS[a.priority],
                          )}
                        >
                          {a.priority}
                        </span>
                      </td>
                      <td className="px-3 py-3 align-top text-muted-foreground">
                        {target}
                      </td>
                      <td className="px-3 py-3 align-top">
                        <AckBar announcementId={a.id} />
                      </td>
                      <td className="px-3 py-3 align-top text-muted-foreground">
                        {format(a.publishedAt, "MMM d, yyyy")}
                      </td>
                      <td className="px-5 py-3 align-top text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon-sm">
                              <MoreHorizontal className="size-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => setViewing(a.id)}>
                              <Eye className="mr-2 size-4" /> View
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              disabled={!a.isActive}
                              onClick={() => onDeactivate(a.id)}
                            >
                              <PowerOff className="mr-2 size-4" /> Deactivate
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <AnnouncementDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={refresh}
      />
      {viewing && (
        <AnnouncementViewDialog
          open={!!viewing}
          onOpenChange={(next) => {
            if (!next) setViewing(null);
          }}
          announcementId={viewing}
        />
      )}
    </div>
  );
}

function AckBar({ announcementId }: { announcementId: string }) {
  const stats = trpc.announcement.getAcknowledgementStats.useQuery({
    announcementId,
  });
  if (stats.isLoading) {
    return <span className="text-xs text-muted-foreground">…</span>;
  }
  if (!stats.data) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }
  const pct = stats.data.percentage;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <span className="text-xs font-semibold tabular-nums text-foreground">
          {pct}%
        </span>
        <span className="text-[10px] text-muted-foreground">
          {stats.data.acknowledgedCount} / {stats.data.targetCount}
        </span>
      </div>
      <div className="h-1.5 w-24 overflow-hidden rounded-full bg-background-subtle">
        <div
          className={cn(
            "h-full rounded-full",
            pct >= 80
              ? "bg-success"
              : pct >= 50
                ? "bg-info"
                : pct >= 20
                  ? "bg-warning"
                  : "bg-danger",
          )}
          style={{ width: `${Math.max(2, pct)}%` }}
        />
      </div>
    </div>
  );
}
