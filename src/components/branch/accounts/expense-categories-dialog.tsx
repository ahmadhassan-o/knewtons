// Manage expense categories — add / rename / activate-deactivate.
// Compact in-dialog list (the "Manage categories" trigger from the
// expenses page opens this).
"use client";
import * as React from "react";
import { toast } from "sonner";
import { Loader2, Plus, Pencil, Power, PowerOff, Check, X } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function ExpenseCategoriesDialog({
  open,
  onOpenChange,
  branchId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  branchId: string;
}) {
  const utils = trpc.useUtils();
  const listQuery = trpc.expense.categoryList.useQuery({ branchId });
  const create = trpc.expense.categoryCreate.useMutation();
  const update = trpc.expense.categoryUpdate.useMutation();
  const remove = trpc.expense.categoryDelete.useMutation();

  const [newName, setNewName] = React.useState("");
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editingName, setEditingName] = React.useState("");

  async function invalidate() {
    await utils.expense.categoryList.invalidate({ branchId });
  }

  async function handleAdd() {
    if (!newName.trim()) return;
    try {
      await create.mutateAsync({ branchId, name: newName.trim() });
      toast.success("Category added.");
      setNewName("");
      await invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  async function handleRename(id: string) {
    if (!editingName.trim()) return;
    try {
      await update.mutateAsync({ id, name: editingName.trim() });
      toast.success("Renamed.");
      setEditingId(null);
      await invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  async function handleToggle(id: string, current: boolean) {
    try {
      await update.mutateAsync({ id, isActive: !current });
      await invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  async function handleDelete(id: string, name: string) {
    if (!confirm(`Delete category "${name}"?`)) return;
    try {
      await remove.mutateAsync({ id });
      toast.success("Deleted.");
      await invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  const rows = listQuery.data ?? [];
  const busy =
    create.isPending || update.isPending || remove.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>Expense categories</DialogTitle>
          <DialogDescription>
            Add and rename buckets for your expenses. Inactive categories stay
            on past expenses but won&apos;t appear when recording a new one.
          </DialogDescription>
        </DialogHeader>

        <div className="flex gap-2">
          <Input
            placeholder="New category name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleAdd();
            }}
          />
          <Button
            onClick={handleAdd}
            disabled={busy || !newName.trim()}
            variant="action"
          >
            {create.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Plus className="size-4" />
            )}
            Add
          </Button>
        </div>

        <div className="max-h-72 overflow-y-auto rounded-md border border-border-soft">
          {listQuery.isLoading ? (
            <p className="px-3 py-4 text-sm text-muted-foreground">Loading…</p>
          ) : rows.length === 0 ? (
            <p className="px-3 py-4 text-sm text-muted-foreground">
              No categories yet.
            </p>
          ) : (
            <ul className="divide-y divide-border-soft">
              {rows.map((c) => (
                <li
                  key={c.id}
                  className="flex items-center gap-2 px-3 py-2 text-sm"
                >
                  {editingId === c.id ? (
                    <>
                      <Input
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        autoFocus
                        className="h-8"
                      />
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        onClick={() => handleRename(c.id)}
                        disabled={busy}
                      >
                        <Check className="size-4 text-success-fg" />
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        onClick={() => setEditingId(null)}
                        disabled={busy}
                      >
                        <X className="size-4" />
                      </Button>
                    </>
                  ) : (
                    <>
                      <span
                        className={
                          c.isActive
                            ? "flex-1 text-foreground"
                            : "flex-1 text-muted-foreground line-through"
                        }
                      >
                        {c.name}
                      </span>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label="Rename"
                        onClick={() => {
                          setEditingId(c.id);
                          setEditingName(c.name);
                        }}
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={c.isActive ? "Deactivate" : "Activate"}
                        onClick={() => handleToggle(c.id, c.isActive)}
                      >
                        {c.isActive ? (
                          <PowerOff className="size-4 text-danger-fg" />
                        ) : (
                          <Power className="size-4 text-success-fg" />
                        )}
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label="Delete"
                        onClick={() => handleDelete(c.id, c.name)}
                      >
                        <X className="size-4 text-danger-fg" />
                      </Button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
