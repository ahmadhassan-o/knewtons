// Active + inactive class lists with section pills, hover actions, and
// the Add / Preset / Edit / Section dialogs. Mounts on the branch
// settings/classes page; owns its own dialog state so the parent server
// page stays a thin gate.
"use client";
import * as React from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  Plus,
  Pencil,
  EyeOff,
  Eye,
  ChevronDown,
  Sparkles,
  GraduationCap,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ClassDialog, type ClassRow } from "./class-dialog";
import { SectionDialog, type SectionRow } from "./section-dialog";
import { PresetsDialog } from "./presets-dialog";

type Section = {
  id: string;
  classId: string;
  name: string;
  capacity: number | null;
  classTeacherId: string | null;
  isActive: boolean;
};

type ClassWithSections = {
  id: string;
  branchId: string;
  academicYearId: string;
  name: string;
  level: number;
  shift: "morning" | "evening" | "all_day";
  isActive: boolean;
  displayOrder: number;
  sections: Section[];
};

const SHIFT_LABELS: Record<ClassWithSections["shift"], string> = {
  morning: "Morning",
  evening: "Evening",
  all_day: "All day",
};

export function ClassesList({
  branchId,
  branchName,
}: {
  branchId: string;
  branchName: string;
}) {
  const utils = trpc.useUtils();
  const classesQuery = trpc.class.listForBranch.useQuery({
    branchId,
    includeInactive: true,
  });
  const deactivate = trpc.class.deactivate.useMutation();
  const activate = trpc.class.activate.useMutation();

  const [showInactive, setShowInactive] = React.useState(false);
  const [addClassOpen, setAddClassOpen] = React.useState(false);
  const [presetsOpen, setPresetsOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ClassWithSections | null>(null);
  const [confirmDeactivate, setConfirmDeactivate] =
    React.useState<ClassWithSections | null>(null);

  // Section dialog state. addingSectionFor = "create"; editingSection = "edit".
  const [addingSectionFor, setAddingSectionFor] =
    React.useState<ClassWithSections | null>(null);
  const [editingSection, setEditingSection] = React.useState<{
    cls: ClassWithSections;
    section: SectionRow;
  } | null>(null);

  const refresh = async () => {
    await utils.class.listForBranch.invalidate({ branchId, includeInactive: true });
  };

  const all = (classesQuery.data ?? []) as ClassWithSections[];
  const active = all.filter((c) => c.isActive);
  const inactive = all.filter((c) => !c.isActive);

  async function handleDeactivate(id: string) {
    try {
      await deactivate.mutateAsync({ id });
      toast.success("Class deactivated.");
      setConfirmDeactivate(null);
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not deactivate");
    }
  }

  async function handleActivate(id: string) {
    try {
      await activate.mutateAsync({ id });
      toast.success("Class activated.");
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not activate");
    }
  }

  if (classesQuery.isLoading) {
    return (
      <div className="grid gap-3">
        <Skeleton className="h-10 rounded-lg" />
        <Skeleton className="h-32 rounded-lg" />
      </div>
    );
  }

  return (
    <div>
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Classes
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Set up your branch&apos;s classes and sections.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPresetsOpen(true)}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-primary-700 transition hover:text-primary-800"
          >
            <Sparkles className="size-4" />
            Quick add presets
          </button>
          <Button variant="action" onClick={() => setAddClassOpen(true)}>
            <Plus className="size-4" /> Add class
          </Button>
        </div>
      </header>

      {active.length === 0 && inactive.length === 0 ? (
        <EmptyState
          onAddClass={() => setAddClassOpen(true)}
          onUsePreset={() => setPresetsOpen(true)}
        />
      ) : (
        <section className="mt-6 grid gap-3">
          {active.map((cls, i) => (
            <ClassCard
              key={cls.id}
              cls={cls}
              index={i}
              onEdit={() => setEditing(cls)}
              onDeactivate={() => setConfirmDeactivate(cls)}
              onAddSection={() => setAddingSectionFor(cls)}
              onEditSection={(section) =>
                setEditingSection({
                  cls,
                  section: {
                    id: section.id,
                    name: section.name,
                    capacity: section.capacity,
                    classTeacherId: section.classTeacherId,
                  },
                })
              }
            />
          ))}
        </section>
      )}

      {inactive.length > 0 && (
        <section className="mt-8">
          <button
            type="button"
            onClick={() => setShowInactive((v) => !v)}
            className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition hover:text-primary-700"
          >
            <ChevronDown
              className={cn(
                "size-4 transition-transform",
                showInactive && "rotate-180",
              )}
            />
            {inactive.length} inactive {inactive.length === 1 ? "class" : "classes"}
          </button>
          {showInactive && (
            <div className="mt-3 grid gap-3">
              {inactive.map((cls, i) => (
                <ClassCard
                  key={cls.id}
                  cls={cls}
                  index={i}
                  muted
                  onEdit={() => setEditing(cls)}
                  onAddSection={() => setAddingSectionFor(cls)}
                  onEditSection={(section) =>
                    setEditingSection({
                      cls,
                      section: {
                        id: section.id,
                        name: section.name,
                        capacity: section.capacity,
                        classTeacherId: section.classTeacherId,
                      },
                    })
                  }
                  onActivate={() => handleActivate(cls.id)}
                />
              ))}
            </div>
          )}
        </section>
      )}

      <ClassDialog
        open={addClassOpen}
        onOpenChange={setAddClassOpen}
        branchId={branchId}
        onSaved={refresh}
      />

      {editing && (
        <ClassDialog
          open={!!editing}
          onOpenChange={(next) => {
            if (!next) setEditing(null);
          }}
          branchId={branchId}
          cls={asClassRow(editing)}
          onSaved={refresh}
        />
      )}

      <PresetsDialog
        open={presetsOpen}
        onOpenChange={setPresetsOpen}
        branchId={branchId}
        onApplied={refresh}
      />

      {addingSectionFor && (
        <SectionDialog
          open={!!addingSectionFor}
          onOpenChange={(next) => {
            if (!next) setAddingSectionFor(null);
          }}
          classId={addingSectionFor.id}
          className={addingSectionFor.name}
          onSaved={refresh}
        />
      )}

      {editingSection && (
        <SectionDialog
          open={!!editingSection}
          onOpenChange={(next) => {
            if (!next) setEditingSection(null);
          }}
          classId={editingSection.cls.id}
          className={editingSection.cls.name}
          section={editingSection.section}
          onSaved={refresh}
        />
      )}

      <AlertDialog
        open={!!confirmDeactivate}
        onOpenChange={(next) => {
          if (!next) setConfirmDeactivate(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Deactivate {confirmDeactivate?.name}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              The class disappears from operational lists but its sections,
              students, and history are preserved. You can reactivate any time.
              Branch: <span className="font-medium">{branchName}</span>.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-danger text-white hover:bg-danger-fg"
              onClick={() =>
                confirmDeactivate && handleDeactivate(confirmDeactivate.id)
              }
            >
              Deactivate
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function asClassRow(c: ClassWithSections): ClassRow {
  return {
    id: c.id,
    name: c.name,
    level: c.level,
    shift: c.shift,
    displayOrder: c.displayOrder,
  };
}

function ClassCard({
  cls,
  index,
  muted = false,
  onEdit,
  onDeactivate,
  onAddSection,
  onEditSection,
  onActivate,
}: {
  cls: ClassWithSections;
  index: number;
  muted?: boolean;
  onEdit: () => void;
  onDeactivate?: () => void;
  onAddSection: () => void;
  onEditSection: (section: Section) => void;
  onActivate?: () => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: index * 0.03, ease: [0.16, 1, 0.3, 1] }}
      className={cn(
        "group relative rounded-xl border bg-card p-4 shadow-[0_1px_0_rgba(20,26,16,0.03)] transition-colors",
        muted
          ? "border-border-soft opacity-70 hover:opacity-100"
          : "border-border-soft hover:border-primary-300",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <GraduationCap className="size-4 shrink-0 text-primary-700" />
            <h3 className="text-base font-semibold tracking-tight text-foreground">
              {cls.name}
            </h3>
            <span className="rounded bg-primary-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-primary-700 tabular-nums">
              L{cls.level}
            </span>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
              {SHIFT_LABELS[cls.shift]}
            </span>
            {!cls.isActive && (
              <span className="rounded-full bg-muted px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                Inactive
              </span>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {cls.sections.length === 0 ? (
              <span className="text-xs text-muted-foreground">No sections.</span>
            ) : (
              cls.sections.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onEditSection(s)}
                  className="inline-flex items-center gap-1 rounded-full border border-border-soft bg-background-subtle px-2.5 py-0.5 text-xs font-medium text-foreground transition hover:border-primary-300 hover:bg-primary-50/40 hover:text-primary-700"
                >
                  <span>{s.name}</span>
                  <span className="text-tertiary-foreground">·</span>
                  <span className="text-tertiary-foreground">
                    {s.capacity != null ? `${s.capacity} cap` : "No limit"}
                  </span>
                </button>
              ))
            )}
            <button
              type="button"
              onClick={onAddSection}
              className="inline-flex items-center gap-1 rounded-full border border-dashed border-primary-200 bg-card px-2 py-0.5 text-xs font-medium text-primary-700 transition hover:bg-primary-50"
            >
              <Plus className="size-3" /> Add section
            </button>
          </div>
        </div>

        <div className="flex shrink-0 items-start gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onEdit}
            aria-label={`Edit ${cls.name}`}
          >
            <Pencil className="size-4" />
          </Button>
          {cls.isActive && onDeactivate && (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onDeactivate}
              aria-label={`Deactivate ${cls.name}`}
              className="hover:text-danger-fg"
            >
              <EyeOff className="size-4" />
            </Button>
          )}
          {!cls.isActive && onActivate && (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onActivate}
              aria-label={`Activate ${cls.name}`}
              className="hover:text-success-fg"
            >
              <Eye className="size-4" />
            </Button>
          )}
        </div>
      </div>
    </motion.div>
  );
}

function EmptyState({
  onAddClass,
  onUsePreset,
}: {
  onAddClass: () => void;
  onUsePreset: () => void;
}) {
  return (
    <div className="mt-8 rounded-xl border border-dashed border-border-soft bg-card px-6 py-14 text-center">
      <GraduationCap className="mx-auto size-8 text-tertiary-foreground" />
      <h2 className="mt-3 text-base font-semibold text-foreground">
        No classes yet
      </h2>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
        Add classes one at a time, or use a preset to set up a typical school
        structure in seconds.
      </p>
      <div className="mt-4 flex flex-col items-center justify-center gap-2 sm:flex-row">
        <Button variant="action" onClick={onAddClass}>
          <Plus className="size-4" /> Add class
        </Button>
        <Button variant="outline" onClick={onUsePreset}>
          <Sparkles className="size-4" /> Use a preset
        </Button>
      </div>
    </div>
  );
}
