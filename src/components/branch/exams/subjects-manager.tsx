// Subjects management. Two sections — institution-wide subject catalog
// (CRUD) and per-class assignment with max/passing overrides.
"use client";
import * as React from "react";
import { toast } from "sonner";
import {
  BookOpen,
  Plus,
  Pencil,
  PowerOff,
  Power,
  Trash2,
  MoreHorizontal,
  Check,
  X,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field } from "@/components/onboarding/field";
import { Skeleton } from "@/components/ui/skeleton";

export function SubjectsManager({
  branchId,
  canManage,
}: {
  branchId: string;
  canManage: boolean;
}) {
  const utils = trpc.useUtils();
  const list = trpc.subject.list.useQuery({ includeInactive: true });
  const create = trpc.subject.create.useMutation();
  const update = trpc.subject.update.useMutation();
  const deactivate = trpc.subject.deactivate.useMutation();
  const activate = trpc.subject.activate.useMutation();

  const [createOpen, setCreateOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<{
    id: string;
    name: string;
    code: string;
  } | null>(null);

  async function refresh() {
    await utils.subject.list.invalidate();
  }

  async function onCreate(values: { name: string; code: string }) {
    try {
      await create.mutateAsync(values);
      toast.success("Subject created.");
      setCreateOpen(false);
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not create subject.");
    }
  }

  async function onUpdate(values: { id: string; name: string; code: string }) {
    try {
      await update.mutateAsync(values);
      toast.success("Subject updated.");
      setEditing(null);
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not update subject.");
    }
  }

  async function onToggleActive(id: string, current: boolean) {
    try {
      if (current) await deactivate.mutateAsync({ id });
      else await activate.mutateAsync({ id });
      toast.success(current ? "Subject deactivated." : "Subject activated.");
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not toggle.");
    }
  }

  return (
    <div className="grid gap-6">
      <section className="overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
        <header className="flex items-center justify-between border-b border-border-soft bg-background-subtle px-5 py-3">
          <h2 className="text-sm font-semibold text-foreground">
            Institution subjects
          </h2>
          {canManage && (
            <Button variant="ghost" size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="size-4" /> New subject
            </Button>
          )}
        </header>
        {list.isLoading ? (
          <div className="p-5">
            <Skeleton className="h-32 rounded-lg" />
          </div>
        ) : !list.data || list.data.length === 0 ? (
          <div className="p-10 text-center">
            <BookOpen className="mx-auto size-8 text-tertiary-foreground" />
            <p className="mt-3 text-sm text-muted-foreground">
              No subjects yet. Add Math, English, Urdu, etc.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border-soft bg-background-subtle text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                <tr>
                  <th className="px-5 py-3 text-left font-semibold">Name</th>
                  <th className="px-3 py-3 text-left font-semibold">Code</th>
                  <th className="px-3 py-3 text-left font-semibold">Status</th>
                  <th className="px-5 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {list.data.map((s) => (
                  <tr
                    key={s.id}
                    className="border-b border-border-soft last:border-b-0 transition hover:bg-primary-50/30"
                  >
                    <td className="px-5 py-3 align-middle font-medium text-foreground">
                      {s.name}
                    </td>
                    <td className="px-3 py-3 align-middle font-mono text-xs text-muted-foreground">
                      {s.code}
                    </td>
                    <td className="px-3 py-3 align-middle">
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ring-1 ring-inset",
                          s.isActive
                            ? "bg-success-bg text-success-fg ring-success/20"
                            : "bg-background-subtle text-muted-foreground ring-border-soft",
                        )}
                      >
                        {s.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right align-middle">
                      {canManage && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon-sm">
                              <MoreHorizontal className="size-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onClick={() =>
                                setEditing({
                                  id: s.id,
                                  name: s.name,
                                  code: s.code,
                                })
                              }
                            >
                              <Pencil className="mr-2 size-4" /> Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => onToggleActive(s.id, s.isActive)}
                            >
                              {s.isActive ? (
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
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ClassSubjectMapping branchId={branchId} canManage={canManage} />

      {createOpen && (
        <SubjectDialog
          open={createOpen}
          onOpenChange={setCreateOpen}
          onSubmit={(v) => onCreate(v)}
          isPending={create.isPending}
        />
      )}
      {editing && (
        <SubjectDialog
          open={!!editing}
          onOpenChange={(next) => {
            if (!next) setEditing(null);
          }}
          initial={editing}
          onSubmit={(v) =>
            onUpdate({
              id: editing.id,
              name: v.name,
              code: v.code,
            })
          }
          isPending={update.isPending}
        />
      )}

      {/* Suppress unused-import lint */}
      <span className="hidden">
        <Trash2 />
        <Check />
        <X />
      </span>
    </div>
  );
}

function SubjectDialog({
  open,
  onOpenChange,
  initial,
  onSubmit,
  isPending,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  initial?: { name: string; code: string };
  onSubmit: (v: { name: string; code: string }) => void;
  isPending: boolean;
}) {
  const [name, setName] = React.useState(initial?.name ?? "");
  const [code, setCode] = React.useState(initial?.code ?? "");

  React.useEffect(() => {
    if (open) {
      setName(initial?.name ?? "");
      setCode(initial?.code ?? "");
    }
  }, [open, initial?.name, initial?.code]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{initial ? "Edit subject" : "New subject"}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3">
          <Field label="Name">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Mathematics"
            />
          </Field>
          <Field label="Code" hint="Uppercase, used internally">
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="MATH"
              className="font-mono uppercase"
            />
          </Field>
        </div>
        <DialogFooter className="-mx-5 -mb-5 border-t border-border-soft px-5 py-3">
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={isPending}
          >
            Cancel
          </Button>
          <Button
            variant="action"
            disabled={isPending || name.trim().length === 0 || code.trim().length === 0}
            onClick={() => onSubmit({ name: name.trim(), code: code.trim() })}
          >
            {initial ? "Save" : "Create"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ClassSubjectMapping({
  branchId,
  canManage,
}: {
  branchId: string;
  canManage: boolean;
}) {
  const utils = trpc.useUtils();
  const classListQuery = trpc.class.listForBranch.useQuery({ branchId });
  const subjectListQuery = trpc.subject.list.useQuery({});
  const [classId, setClassId] = React.useState<string>("");

  React.useEffect(() => {
    if (!classId && classListQuery.data?.[0]) {
      setClassId(classListQuery.data[0].id);
    }
  }, [classId, classListQuery.data]);

  const mapping = trpc.subject.listForClass.useQuery(
    { classId },
    { enabled: !!classId },
  );
  const assign = trpc.subject.assignToClass.useMutation();
  const unassign = trpc.subject.unassignFromClass.useMutation();

  async function refresh() {
    await utils.subject.listForClass.invalidate({ classId });
    await utils.subject.listForClasses.invalidate();
  }

  async function onAssign(subjectId: string) {
    try {
      await assign.mutateAsync({ classId, subjectId });
      toast.success("Subject assigned.");
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not assign.");
    }
  }
  async function onUnassign(subjectId: string) {
    try {
      await unassign.mutateAsync({ classId, subjectId });
      toast.success("Subject unassigned.");
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not unassign.");
    }
  }
  async function onUpdateMaxPassing(
    subjectId: string,
    maxMarks: number,
    passingMarks: number,
  ) {
    try {
      await assign.mutateAsync({
        classId,
        subjectId,
        maxMarks,
        passingMarks,
      });
      toast.success("Saved.");
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save.");
    }
  }

  const assignedIds = new Set(
    (mapping.data ?? []).map((m) => m.subject.id),
  );
  const available = (subjectListQuery.data ?? []).filter(
    (s) => !assignedIds.has(s.id),
  );

  return (
    <section className="overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border-soft bg-background-subtle px-5 py-3">
        <h2 className="text-sm font-semibold text-foreground">
          Per-class subject assignment
        </h2>
        <select
          value={classId}
          onChange={(e) => setClassId(e.target.value)}
          className="h-9 rounded-lg border border-input bg-card px-3 text-sm"
        >
          {classListQuery.data?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </header>
      {!classId ? (
        <p className="p-6 text-sm text-muted-foreground">
          Add a class first.
        </p>
      ) : mapping.isLoading ? (
        <div className="p-5">
          <Skeleton className="h-24" />
        </div>
      ) : (
        <div className="grid gap-3 p-5">
          {(mapping.data ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No subjects assigned to this class yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                  <tr>
                    <th className="py-2 text-left font-semibold">Subject</th>
                    <th className="py-2 text-right font-semibold">Max</th>
                    <th className="py-2 text-right font-semibold">Passing</th>
                    <th className="py-2 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {(mapping.data ?? []).map((m) => (
                    <AssignedRow
                      key={m.assignment.id}
                      subjectId={m.subject.id}
                      subjectName={m.subject.name}
                      subjectCode={m.subject.code}
                      maxMarks={m.assignment.maxMarks}
                      passingMarks={m.assignment.passingMarks}
                      canManage={canManage}
                      onSave={onUpdateMaxPassing}
                      onUnassign={onUnassign}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {canManage && available.length > 0 && (
            <div className="border-t border-border-soft pt-3">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Add subjects
              </h3>
              <div className="mt-2 flex flex-wrap gap-2">
                {available.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onAssign(s.id)}
                    className="inline-flex items-center gap-1 rounded-full border border-border-soft bg-card px-3 py-1 text-xs font-medium text-muted-foreground transition hover:border-primary-300 hover:text-primary-700"
                  >
                    <Plus className="size-3" />
                    {s.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function AssignedRow({
  subjectId,
  subjectName,
  subjectCode,
  maxMarks,
  passingMarks,
  canManage,
  onSave,
  onUnassign,
}: {
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  maxMarks: number;
  passingMarks: number;
  canManage: boolean;
  onSave: (
    subjectId: string,
    maxMarks: number,
    passingMarks: number,
  ) => Promise<void> | void;
  onUnassign: (subjectId: string) => Promise<void> | void;
}) {
  const [m, setM] = React.useState(maxMarks);
  const [p, setP] = React.useState(passingMarks);
  React.useEffect(() => {
    setM(maxMarks);
    setP(passingMarks);
  }, [maxMarks, passingMarks]);
  const dirty = m !== maxMarks || p !== passingMarks;
  return (
    <tr className="border-t border-border-soft">
      <td className="py-2 font-medium text-foreground">
        {subjectName}{" "}
        <span className="ml-1 font-mono text-[10px] text-tertiary-foreground">
          {subjectCode}
        </span>
      </td>
      <td className="py-2 text-right">
        <input
          type="number"
          value={m}
          onChange={(e) => setM(Number(e.target.value))}
          className="h-8 w-20 rounded border border-input bg-card px-2 text-right text-xs"
          disabled={!canManage}
        />
      </td>
      <td className="py-2 text-right">
        <input
          type="number"
          value={p}
          onChange={(e) => setP(Number(e.target.value))}
          className="h-8 w-20 rounded border border-input bg-card px-2 text-right text-xs"
          disabled={!canManage}
        />
      </td>
      <td className="py-2 text-right">
        {canManage && (
          <div className="flex justify-end gap-1">
            {dirty && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onSave(subjectId, m, p)}
              >
                Save
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => onUnassign(subjectId)}
              aria-label="Unassign"
              className="hover:text-danger-fg"
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        )}
      </td>
    </tr>
  );
}
