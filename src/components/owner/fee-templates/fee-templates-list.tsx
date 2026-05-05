// Fee templates index. Owns the create + edit + apply-to-class dialog
// state. The table mirrors the team-list visuals (oat-50 hover, rounded
// rows) for visual continuity across owner-shell surfaces.
"use client";
import * as React from "react";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  Plus,
  MoreHorizontal,
  FileText,
  Pencil,
  Power,
  PowerOff,
  Wand2,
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
import { ApplyDialog } from "./apply-dialog";

const LEVEL_LABELS: Record<string, string> = {
  "pre-school": "Pre-school",
  primary: "Primary",
  middle: "Middle",
  secondary: "Secondary",
  college: "College",
};

export function FeeTemplatesList() {
  const utils = trpc.useUtils();
  const list = trpc.feeTemplate.list.useQuery({ includeInactive: true });
  const deactivate = trpc.feeTemplate.deactivate.useMutation();
  const activate = trpc.feeTemplate.activate.useMutation();

  const [createOpen, setCreateOpen] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [applyingId, setApplyingId] = React.useState<string | null>(null);

  const refresh = async () => {
    await utils.feeTemplate.list.invalidate();
  };

  async function toggleActive(id: string, active: boolean) {
    try {
      if (active) await deactivate.mutateAsync({ id });
      else await activate.mutateAsync({ id });
      toast.success(active ? "Template deactivated." : "Template activated.");
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not update template.");
    }
  }

  return (
    <div>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Fee templates
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Define standard fee structures branches can adopt.
          </p>
        </div>
        <Button variant="action" onClick={() => setCreateOpen(true)}>
          <Plus className="size-4" /> New template
        </Button>
      </header>

      {list.isLoading ? (
        <div className="mt-5">
          <Skeleton className="h-32 rounded-xl" />
        </div>
      ) : !list.data || list.data.length === 0 ? (
        <div className="mt-5 rounded-xl border border-dashed border-border-soft bg-card p-10 text-center">
          <FileText className="mx-auto size-8 text-tertiary-foreground" />
          <h2 className="mt-3 text-base font-semibold text-foreground">
            No templates yet
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Create one to standardize fees across branches.
          </p>
          <Button
            variant="action"
            className="mt-4"
            onClick={() => setCreateOpen(true)}
          >
            <Plus className="size-4" /> New template
          </Button>
        </div>
      ) : (
        <section className="mt-5 overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border-soft bg-background-subtle text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                <tr>
                  <th className="px-5 py-3 text-left font-semibold">Name</th>
                  <th className="px-3 py-3 text-left font-semibold">
                    Description
                  </th>
                  <th className="px-3 py-3 text-left font-semibold">
                    Target levels
                  </th>
                  <th className="px-3 py-3 text-right font-semibold">Lines</th>
                  <th className="px-3 py-3 text-left font-semibold">Status</th>
                  <th className="px-3 py-3 text-left font-semibold">Created</th>
                  <th className="px-5 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {list.data.map((t) => (
                  <tr
                    key={t.id}
                    className="border-b border-border-soft last:border-b-0 transition hover:bg-primary-50/40"
                  >
                    <td className="px-5 py-3 align-top">
                      <span className="font-medium text-foreground">
                        {t.name}
                      </span>
                    </td>
                    <td className="px-3 py-3 align-top text-muted-foreground">
                      <span className="line-clamp-2 max-w-[28ch]">
                        {t.description ?? "—"}
                      </span>
                    </td>
                    <td className="px-3 py-3 align-top">
                      {t.targetClassLevels.length === 0 ? (
                        <span className="text-muted-foreground">—</span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {t.targetClassLevels.map((lvl) => (
                            <span
                              key={lvl}
                              className="rounded-full bg-primary-100 px-2 py-0.5 text-[10px] font-semibold text-primary-700"
                            >
                              {LEVEL_LABELS[lvl] ?? lvl}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right align-top tabular-nums text-foreground">
                      {t.lineCount}
                    </td>
                    <td className="px-3 py-3 align-top">
                      <span
                        className={cn(
                          "inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ring-1 ring-inset",
                          t.isActive
                            ? "bg-success-bg text-success-fg ring-success/20"
                            : "bg-background-subtle text-muted-foreground ring-border-soft",
                        )}
                      >
                        {t.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-3 py-3 align-top text-muted-foreground">
                      {format(t.createdAt, "MMM d, yyyy")}
                    </td>
                    <td className="px-5 py-3 align-top text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon-sm">
                            <MoreHorizontal className="size-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => setEditingId(t.id)}>
                            <Pencil className="mr-2 size-4" /> Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            disabled={!t.isActive}
                            onClick={() => setApplyingId(t.id)}
                          >
                            <Wand2 className="mr-2 size-4" /> Apply to class
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onClick={() => toggleActive(t.id, t.isActive)}
                          >
                            {t.isActive ? (
                              <>
                                <PowerOff className="mr-2 size-4" /> Deactivate
                              </>
                            ) : (
                              <>
                                <Power className="mr-2 size-4" /> Activate
                              </>
                            )}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <TemplateDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        templateId={null}
        onSaved={refresh}
      />
      {editingId && (
        <TemplateDialog
          open={!!editingId}
          onOpenChange={(next) => {
            if (!next) setEditingId(null);
          }}
          templateId={editingId}
          onSaved={refresh}
        />
      )}
      {applyingId && (
        <ApplyDialog
          open={!!applyingId}
          onOpenChange={(next) => {
            if (!next) setApplyingId(null);
          }}
          templateId={applyingId}
        />
      )}
    </div>
  );
}
