// Fee categories card. Drag-to-reorder via @dnd-kit/sortable. Add and
// edit dialogs are reused; deactivate is a single mutation.
"use client";
import * as React from "react";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  Plus,
  GripVertical,
  Pencil,
  Power,
  PowerOff,
  Loader2,
  Layers,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { formatPKR } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CategoryDialog } from "./category-dialog";
import type { FeeCategory } from "@/db/schema/fees";

type FeeCategoryType = "monthly" | "one_time" | "term" | "annual";

const TYPE_LABELS: Record<FeeCategoryType, string> = {
  monthly: "Monthly",
  one_time: "One-time",
  term: "Term",
  annual: "Annual",
};

const TYPE_TONE: Record<FeeCategoryType, string> = {
  monthly: "bg-primary-100 text-primary-700",
  one_time: "bg-info-bg text-info-fg",
  term: "bg-warning-bg text-warning-fg",
  annual: "bg-accent/15 text-foreground",
};

export function CategoriesSection({
  branchId,
  canManage,
}: {
  branchId: string;
  canManage: boolean;
}) {
  const utils = trpc.useUtils();
  const categoriesQuery = trpc.feeCategory.list.useQuery({
    branchId,
    includeInactive: true,
  });
  const reorder = trpc.feeCategory.reorder.useMutation();
  const deactivate = trpc.feeCategory.deactivate.useMutation();
  const activate = trpc.feeCategory.activate.useMutation();

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<FeeCategory | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  // Local copy so we can render the new order optimistically while the
  // mutation is in flight.
  const [localOrder, setLocalOrder] = React.useState<FeeCategory[] | null>(
    null,
  );
  const rows = localOrder ?? categoriesQuery.data ?? [];

  React.useEffect(() => {
    setLocalOrder(null);
  }, [categoriesQuery.data]);

  async function handleDragEnd(e: DragEndEvent) {
    if (!canManage) return;
    if (!e.over || e.active.id === e.over.id) return;
    const current = rows.map((r) => r.id);
    const oldIdx = current.indexOf(String(e.active.id));
    const newIdx = current.indexOf(String(e.over.id));
    if (oldIdx === -1 || newIdx === -1) return;
    const next = arrayMove(rows, oldIdx, newIdx);
    setLocalOrder(next);
    try {
      await reorder.mutateAsync({
        branchId,
        orderedIds: next.map((r) => r.id),
      });
      await utils.feeCategory.list.invalidate({ branchId });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Reorder failed");
      setLocalOrder(null);
    }
  }

  async function handleDeactivate(c: FeeCategory) {
    try {
      await deactivate.mutateAsync({ id: c.id });
      toast.success(`${c.name} deactivated.`);
      await utils.feeCategory.list.invalidate({ branchId });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  async function handleActivate(c: FeeCategory) {
    try {
      await activate.mutateAsync({ id: c.id });
      toast.success(`${c.name} activated.`);
      await utils.feeCategory.list.invalidate({ branchId });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  return (
    <section className="rounded-2xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
      <header className="flex items-start justify-between gap-3 border-b border-border-soft px-5 py-4">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-foreground md:text-lg">
            Fee categories
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Define what types of fees you charge.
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
            <Plus className="size-4" /> Add category
          </Button>
        )}
      </header>

      <div className="px-5 py-4">
        {categoriesQuery.isLoading ? (
          <div className="grid gap-2">
            <Skeleton className="h-10 rounded-lg" />
            <Skeleton className="h-10 rounded-lg" />
            <Skeleton className="h-10 rounded-lg" />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            canManage={canManage}
            onAdd={() => {
              setEditing(null);
              setDialogOpen(true);
            }}
          />
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={rows.map((r) => r.id)}
              strategy={verticalListSortingStrategy}
            >
              <ul className="grid gap-2">
                {rows.map((c) => (
                  <SortableRow
                    key={c.id}
                    category={c}
                    canManage={canManage}
                    onEdit={() => {
                      setEditing(c);
                      setDialogOpen(true);
                    }}
                    onDeactivate={() => handleDeactivate(c)}
                    onActivate={() => handleActivate(c)}
                    busy={deactivate.isPending || activate.isPending}
                  />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
        )}
      </div>

      <CategoryDialog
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
                code: editing.code,
                type: editing.type,
                defaultAmount: editing.defaultAmount,
              }
            : undefined
        }
      />
    </section>
  );
}

function SortableRow({
  category,
  canManage,
  onEdit,
  onDeactivate,
  onActivate,
  busy,
}: {
  category: FeeCategory;
  canManage: boolean;
  onEdit: () => void;
  onDeactivate: () => void;
  onActivate: () => void;
  busy: boolean;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: category.id, disabled: !canManage });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={cn(
        "grid grid-cols-[auto_1fr_auto_auto_auto_auto] items-center gap-3 rounded-lg border border-border-soft bg-card px-3 py-2.5 text-sm shadow-[0_1px_0_rgba(20,26,16,0.03)] transition-colors",
        isDragging && "opacity-60 shadow-md ring-1 ring-primary-300",
        !category.isActive && "bg-background-subtle/40 opacity-70",
      )}
    >
      <button
        type="button"
        aria-label="Drag to reorder"
        {...attributes}
        {...listeners}
        disabled={!canManage}
        className={cn(
          "grid size-7 place-items-center rounded text-tertiary-foreground hover:bg-primary-50 hover:text-primary-700",
          !canManage && "cursor-not-allowed",
        )}
      >
        <GripVertical className="size-4" />
      </button>

      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate font-medium text-foreground">
            {category.name}
          </span>
          <span className="rounded bg-background-subtle px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
            {category.code}
          </span>
        </div>
      </div>

      <span
        className={cn(
          "inline-flex h-5 items-center rounded-full px-2 text-[11px] font-medium",
          TYPE_TONE[category.type],
        )}
      >
        {TYPE_LABELS[category.type]}
      </span>

      <span className="tabular-nums text-foreground">
        {formatPKR(category.defaultAmount)}
      </span>

      <span
        className={cn(
          "inline-flex h-5 items-center rounded-full px-2 text-[10px] font-medium ring-1 ring-inset",
          category.isActive
            ? "bg-success-bg text-success-fg ring-success/20"
            : "bg-background-subtle text-muted-foreground ring-border-soft",
        )}
      >
        {category.isActive ? "Active" : "Inactive"}
      </span>

      {canManage && (
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Edit category"
            onClick={onEdit}
            disabled={busy}
          >
            <Pencil className="size-4" />
          </Button>
          {category.isActive ? (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Deactivate category"
              onClick={onDeactivate}
              disabled={busy}
            >
              {busy ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <PowerOff className="size-4 text-danger-fg" />
              )}
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Activate category"
              onClick={onActivate}
              disabled={busy}
            >
              {busy ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Power className="size-4 text-success-fg" />
              )}
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

function EmptyState({
  canManage,
  onAdd,
}: {
  canManage: boolean;
  onAdd: () => void;
}) {
  return (
    <div className="grid place-items-center gap-3 rounded-xl border border-dashed border-border-soft bg-background-subtle/30 px-6 py-10 text-center">
      <div className="grid size-12 place-items-center rounded-full bg-primary-100 text-primary-700">
        <Layers className="size-5" />
      </div>
      <div>
        <h3 className="text-sm font-semibold text-foreground">
          No fee categories yet
        </h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Add your first to start.
        </p>
      </div>
      {canManage && (
        <Button variant="action" size="sm" onClick={onAdd}>
          <Plus className="size-4" /> Add category
        </Button>
      )}
    </div>
  );
}
