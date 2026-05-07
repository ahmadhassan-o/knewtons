// Templates index. System defaults render with a "System default — clone
// to edit" badge and a disabled edit button; cloning yields a regular
// tenant-owned row that can be edited in place.
"use client";
import * as React from "react";
import { toast } from "sonner";
import {
  Plus,
  FileText,
  MoreHorizontal,
  Pencil,
  Copy,
  Power,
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
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TemplateDialog } from "./template-dialog";
import type { TemplateCategory } from "@/lib/templates";

const CATEGORY_LABELS: Record<string, string> = {
  fee_reminder: "Fee reminder",
  attendance_alert: "Attendance",
  exam_result: "Exam result",
  welcome: "Welcome",
  general: "General",
  custom: "Custom",
};

type TemplateRow = {
  id: string;
  name: string;
  category: TemplateCategory;
  channel: "sms" | "whatsapp" | "multi";
  bodyTemplate: string;
  isActive: boolean;
  isSystem: boolean;
};

export function TemplatesTab({
  branchId,
  canManage,
}: {
  branchId: string;
  canManage: boolean;
}) {
  void branchId;
  const utils = trpc.useUtils();
  const list = trpc.messageTemplate.list.useQuery({
    includeInactive: true,
  });
  const deactivate = trpc.messageTemplate.deactivate.useMutation();
  const activate = trpc.messageTemplate.activate.useMutation();

  const [createOpen, setCreateOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<TemplateRow | null>(null);

  async function refresh() {
    await utils.messageTemplate.list.invalidate();
  }

  async function onToggleActive(id: string, current: boolean) {
    try {
      if (current) await deactivate.mutateAsync({ id });
      else await activate.mutateAsync({ id });
      toast.success(current ? "Template deactivated." : "Template activated.");
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not update.");
    }
  }

  return (
    <div>
      <header className="flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          Message templates
        </h2>
        {canManage && (
          <Button variant="action" onClick={() => setCreateOpen(true)}>
            <Plus className="size-4" /> New template
          </Button>
        )}
      </header>

      <section className="mt-3 overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
        {list.isLoading ? (
          <div className="p-5">
            <Skeleton className="h-32" />
          </div>
        ) : !list.data || list.data.length === 0 ? (
          <div className="p-10 text-center">
            <FileText className="mx-auto size-8 text-tertiary-foreground" />
            <p className="mt-3 text-sm text-muted-foreground">
              No templates yet.
            </p>
            {canManage && (
              <Button
                variant="action"
                className="mt-4"
                onClick={() => setCreateOpen(true)}
              >
                <Plus className="size-4" /> New template
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border-soft bg-background-subtle text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                <tr>
                  <th className="px-5 py-3 text-left font-semibold">Name</th>
                  <th className="px-3 py-3 text-left font-semibold">
                    Category
                  </th>
                  <th className="px-3 py-3 text-left font-semibold">
                    Channel
                  </th>
                  <th className="px-3 py-3 text-left font-semibold">Status</th>
                  <th className="px-5 py-3 text-right font-semibold">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.data.map((t) => (
                  <tr
                    key={t.id}
                    className="border-b border-border-soft last:border-b-0 transition hover:bg-primary-50/30"
                  >
                    <td className="px-5 py-3 align-middle">
                      <p className="font-medium text-foreground">{t.name}</p>
                      {t.isSystem && (
                        <span className="mt-0.5 inline-block rounded-full bg-warning-bg px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-warning-fg ring-1 ring-warning/20">
                          System default — clone to edit
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 align-middle text-muted-foreground">
                      {CATEGORY_LABELS[t.category] ?? t.category}
                    </td>
                    <td className="px-3 py-3 align-middle">
                      <span className="rounded-full bg-background-subtle px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-foreground ring-1 ring-inset ring-border-soft">
                        {t.channel}
                      </span>
                    </td>
                    <td className="px-3 py-3 align-middle">
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ring-1 ring-inset",
                          t.isActive
                            ? "bg-success-bg text-success-fg ring-success/20"
                            : "bg-background-subtle text-muted-foreground ring-border-soft",
                        )}
                      >
                        {t.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right align-middle">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon-sm">
                            <MoreHorizontal className="size-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onClick={() => setEditing(t as TemplateRow)}
                          >
                            {t.isSystem ? (
                              <>
                                <Eye className="mr-2 size-4" /> View
                              </>
                            ) : (
                              <>
                                <Pencil className="mr-2 size-4" /> Edit
                              </>
                            )}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => setEditing(t as TemplateRow)}
                          >
                            <Copy className="mr-2 size-4" /> Clone
                          </DropdownMenuItem>
                          {canManage && !t.isSystem && (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={() =>
                                  onToggleActive(t.id, t.isActive)
                                }
                              >
                                {t.isActive ? (
                                  <>
                                    <PowerOff className="mr-2 size-4" />{" "}
                                    Deactivate
                                  </>
                                ) : (
                                  <>
                                    <Power className="mr-2 size-4" /> Activate
                                  </>
                                )}
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {createOpen && (
        <TemplateDialog
          open={createOpen}
          onOpenChange={setCreateOpen}
          onSaved={refresh}
        />
      )}
      {editing && (
        <TemplateDialog
          open={!!editing}
          onOpenChange={(next) => {
            if (!next) setEditing(null);
          }}
          initial={editing}
          onSaved={refresh}
        />
      )}
    </div>
  );
}
