// Institution-wide concession list. Add / edit / activate / deactivate.
"use client";
import * as React from "react";
import { Plus, Pencil, Power, PowerOff, Loader2, BadgePercent } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { formatPKR } from "@/lib/format";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { ConcessionDialog } from "./concession-dialog";
import type { FeeConcession } from "@/db/schema/fees";

const TYPE_LABELS: Record<string, string> = {
  sibling: "Sibling",
  scholarship: "Scholarship",
  staff_child: "Staff Child",
  custom: "Custom",
};

const TYPE_TONE: Record<string, string> = {
  sibling: "bg-info-bg text-info-fg",
  scholarship: "bg-warning-bg text-warning-fg",
  staff_child: "bg-primary-100 text-primary-700",
  custom: "bg-accent/15 text-foreground",
};

export function ConcessionsSection({
  branchId,
  canManage,
}: {
  branchId: string;
  canManage: boolean;
}) {
  const utils = trpc.useUtils();
  const concessionsQuery = trpc.feeConcession.list.useQuery({
    includeInactive: true,
  });
  const deactivate = trpc.feeConcession.deactivate.useMutation();
  const activate = trpc.feeConcession.activate.useMutation();

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<FeeConcession | null>(null);

  async function handleDeactivate(c: FeeConcession) {
    try {
      await deactivate.mutateAsync({ id: c.id });
      toast.success(`${c.name} deactivated.`);
      await utils.feeConcession.list.invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  async function handleActivate(c: FeeConcession) {
    try {
      await activate.mutateAsync({ id: c.id });
      toast.success(`${c.name} activated.`);
      await utils.feeConcession.list.invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  const rows = concessionsQuery.data ?? [];

  return (
    <section className="rounded-2xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
      <header className="flex items-start justify-between gap-3 border-b border-border-soft px-5 py-4">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-foreground md:text-lg">
            Concessions &amp; discounts
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Define discounts that can be applied to students.
          </p>
        </div>
        {canManage && (
          <Button
            variant="action"
            size="sm"
            onClick={() => {
              setEditing(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="size-4" /> Add concession
          </Button>
        )}
      </header>

      <div className="px-5 py-4">
        {concessionsQuery.isLoading ? (
          <div className="grid gap-2">
            <Skeleton className="h-10 rounded-lg" />
            <Skeleton className="h-10 rounded-lg" />
          </div>
        ) : rows.length === 0 ? (
          <div className="grid place-items-center gap-3 rounded-xl border border-dashed border-border-soft bg-background-subtle/30 px-6 py-10 text-center">
            <div className="grid size-12 place-items-center rounded-full bg-primary-100 text-primary-700">
              <BadgePercent className="size-5" />
            </div>
            <p className="text-sm font-medium text-foreground">
              No concessions defined.
            </p>
            {canManage && (
              <Button
                variant="action"
                size="sm"
                onClick={() => {
                  setEditing(null);
                  setDialogOpen(true);
                }}
              >
                <Plus className="size-4" /> Add concession
              </Button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop */}
            <div className="hidden overflow-hidden rounded-xl border border-border-soft md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Discount</TableHead>
                    <TableHead>Applies to</TableHead>
                    <TableHead>Auto-apply</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-9" aria-label="Actions" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-medium text-foreground">
                        {c.name}
                      </TableCell>
                      <TableCell>
                        <span
                          className={cn(
                            "inline-flex h-5 items-center rounded-full px-2 text-[11px] font-medium",
                            TYPE_TONE[c.type] ?? "bg-background-subtle",
                          )}
                        >
                          {TYPE_LABELS[c.type] ?? c.type}
                        </span>
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {formatDiscount(c)}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {c.appliesToCategories.length === 0
                          ? "All categories"
                          : c.appliesToCategories.join(", ")}
                      </TableCell>
                      <TableCell>
                        {c.isAutoApply ? (
                          <span className="text-success-fg">✓</span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <span
                          className={cn(
                            "inline-flex h-5 items-center rounded-full px-2 text-[10px] font-medium ring-1 ring-inset",
                            c.isActive
                              ? "bg-success-bg text-success-fg ring-success/20"
                              : "bg-background-subtle text-muted-foreground ring-border-soft",
                          )}
                        >
                          {c.isActive ? "Active" : "Inactive"}
                        </span>
                      </TableCell>
                      <TableCell>
                        {canManage && (
                          <div className="flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label="Edit"
                              onClick={() => {
                                setEditing(c);
                                setDialogOpen(true);
                              }}
                            >
                              <Pencil className="size-4" />
                            </Button>
                            {c.isActive ? (
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label="Deactivate"
                                onClick={() => handleDeactivate(c)}
                                disabled={deactivate.isPending}
                              >
                                {deactivate.isPending ? (
                                  <Loader2 className="size-4 animate-spin" />
                                ) : (
                                  <PowerOff className="size-4 text-danger-fg" />
                                )}
                              </Button>
                            ) : (
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label="Activate"
                                onClick={() => handleActivate(c)}
                                disabled={activate.isPending}
                              >
                                {activate.isPending ? (
                                  <Loader2 className="size-4 animate-spin" />
                                ) : (
                                  <Power className="size-4 text-success-fg" />
                                )}
                              </Button>
                            )}
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* Mobile cards */}
            <ul className="grid gap-2 md:hidden">
              {rows.map((c) => (
                <li
                  key={c.id}
                  className="rounded-xl border border-border-soft bg-card p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium text-foreground">{c.name}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {TYPE_LABELS[c.type]} · {formatDiscount(c)}
                      </p>
                    </div>
                    {canManage && (
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label="Edit"
                          onClick={() => {
                            setEditing(c);
                            setDialogOpen(true);
                          }}
                        >
                          <Pencil className="size-4" />
                        </Button>
                      </div>
                    )}
                  </div>
                  <p className="mt-2 text-[11px] text-muted-foreground">
                    {c.appliesToCategories.length === 0
                      ? "Applies to all categories"
                      : `Applies to: ${c.appliesToCategories.join(", ")}`}
                  </p>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <ConcessionDialog
        open={dialogOpen}
        onOpenChange={(o) => {
          setDialogOpen(o);
          if (!o) setEditing(null);
        }}
        branchId={branchId}
        initial={
          editing
            ? {
                id: editing.id,
                name: editing.name,
                type: editing.type,
                discountType: editing.discountType,
                discountValue: editing.discountValue,
                appliesToCategories: editing.appliesToCategories,
                isAutoApply: editing.isAutoApply,
              }
            : undefined
        }
      />
    </section>
  );
}

function formatDiscount(c: FeeConcession): string {
  if (c.discountType === "percentage") {
    return `${Number(c.discountValue)}%`;
  }
  return formatPKR(c.discountValue);
}
