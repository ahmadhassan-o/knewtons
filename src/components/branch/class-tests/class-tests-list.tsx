// Class tests list. Filters (class, section, month range) are local
// state — the per-branch list is small so no URL syncing here. Empty
// state nudges the operator to create the first one.
"use client";
import * as React from "react";
import Link from "next/link";
import { format } from "date-fns";
import {
  Plus,
  ClipboardCheck,
  Pencil,
  Trash2,
  BellRing,
  BellOff,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from "@/components/ui/table";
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
import { GraduationCap } from "lucide-react";
import { SetupGate } from "@/components/branch/common/setup-gate";

function monthInputToDate(v: string | undefined): Date | null {
  if (!v) return null;
  const [y, m] = v.split("-").map((n) => parseInt(n, 10));
  if (!y || !m) return null;
  return new Date(y, m - 1, 1);
}

function monthInputToEndDate(v: string | undefined): Date | null {
  if (!v) return null;
  const [y, m] = v.split("-").map((n) => parseInt(n, 10));
  if (!y || !m) return null;
  // last day of month
  return new Date(y, m, 0);
}

export function ClassTestsList({
  branchId,
  canManage,
}: {
  branchId: string;
  canManage: boolean;
}) {
  const [classId, setClassId] = React.useState<string>("");
  const [sectionId, setSectionId] = React.useState<string>("");
  const [monthFromInput, setMonthFromInput] = React.useState<string>("");
  const [monthToInput, setMonthToInput] = React.useState<string>("");
  const [toDelete, setToDelete] = React.useState<{
    id: string;
    name: string;
  } | null>(null);

  const classesQ = trpc.class.listForBranch.useQuery({
    branchId,
    includeInactive: false,
  });
  const classOptions = classesQ.data ?? [];

  const sectionsOfClass = React.useMemo(() => {
    if (!classId) return [];
    return classOptions.find((c) => c.id === classId)?.sections ?? [];
  }, [classId, classOptions]);

  const listQ = trpc.classTest.list.useQuery({
    branchId,
    classId: classId || undefined,
    sectionId: sectionId || undefined,
    monthFrom: monthInputToDate(monthFromInput) ?? undefined,
    monthTo: monthInputToEndDate(monthToInput) ?? undefined,
  });

  const utils = trpc.useUtils();
  const deleteMut = trpc.classTest.delete.useMutation({
    onSuccess: () => {
      toast.success("Test deleted.");
      setToDelete(null);
      utils.classTest.list.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });

  function resetFilters() {
    setClassId("");
    setSectionId("");
    setMonthFromInput("");
    setMonthToInput("");
  }

  const rows = listQ.data ?? [];

  // Setup gate: tests attach to a class. Same query the filter dropdown
  // already runs, so no parallel check.
  const hasClasses = (classOptions?.length ?? 0) > 0;
  const classesLoaded = !classesQ.isLoading;

  return (
    <div>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Class tests
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Weekly tests, monthly tests, surprise quizzes — recorded
            per class with optional SMS to parents.
          </p>
        </div>
        {canManage && hasClasses && (
          <Button variant="action" asChild>
            <Link href={`/b/${branchId}/tests/new`}>
              <Plus className="size-4" /> New test
            </Link>
          </Button>
        )}
      </header>

      {classesLoaded && !hasClasses ? (
        <div className="mt-5">
          <SetupGate
            icon={<GraduationCap className="size-7" />}
            title="Add classes first"
            description="Class tests are recorded per class. Set up your branch's classes before scheduling a test."
            primaryCta={{
              label: "Set up classes",
              href: `/b/${branchId}/settings/classes`,
            }}
          />
        </div>
      ) : (
        <>
      <section className="mt-5 grid gap-3 rounded-xl border border-border-soft bg-card p-4 md:grid-cols-4">
        <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
          Class
          <select
            value={classId}
            onChange={(e) => {
              setClassId(e.target.value);
              setSectionId("");
            }}
            className="h-9 rounded-lg border border-input bg-transparent px-2 text-sm text-foreground"
          >
            <option value="">All classes</option>
            {classOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
          Section
          <select
            value={sectionId}
            onChange={(e) => setSectionId(e.target.value)}
            disabled={!classId}
            className="h-9 rounded-lg border border-input bg-transparent px-2 text-sm text-foreground disabled:opacity-50"
          >
            <option value="">All sections</option>
            {sectionsOfClass.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
          From month
          <input
            type="month"
            value={monthFromInput}
            onChange={(e) => setMonthFromInput(e.target.value)}
            className="h-9 rounded-lg border border-input bg-transparent px-2 text-sm text-foreground"
          />
        </label>
        <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
          To month
          <input
            type="month"
            value={monthToInput}
            onChange={(e) => setMonthToInput(e.target.value)}
            className="h-9 rounded-lg border border-input bg-transparent px-2 text-sm text-foreground"
          />
        </label>
        {(classId || sectionId || monthFromInput || monthToInput) && (
          <div className="md:col-span-4">
            <Button variant="ghost" size="sm" onClick={resetFilters}>
              Clear filters
            </Button>
          </div>
        )}
      </section>

      <section className="mt-4 overflow-hidden rounded-xl border border-border-soft bg-card">
        {listQ.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Loading tests…
          </div>
        ) : rows.length === 0 ? (
          <EmptyState canManage={canManage} branchId={branchId} />
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Test</TableHead>
                    <TableHead>Class · Section</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Subjects</TableHead>
                    <TableHead>Marks entered</TableHead>
                    <TableHead>Notify</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow key={r.test.id}>
                      <TableCell className="font-medium text-foreground">
                        <Link
                          href={`/b/${branchId}/tests/${r.test.id}`}
                          className="hover:underline"
                        >
                          {r.test.name}
                        </Link>
                      </TableCell>
                      <TableCell>
                        {r.class?.name ?? "—"}
                        {r.section ? ` · ${r.section.name}` : " · All sections"}
                      </TableCell>
                      <TableCell>
                        {format(new Date(r.test.testDate), "PP")}
                      </TableCell>
                      <TableCell>
                        <span className="inline-flex items-center rounded-full bg-background-subtle px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                          {r.subjects.length} subject
                          {r.subjects.length === 1 ? "" : "s"} · {r.test.totalMarks} marks
                        </span>
                      </TableCell>
                      <TableCell>
                        {r.recordedStudents} / {r.totalStudents}
                      </TableCell>
                      <TableCell>
                        {r.test.notifyParents ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-success-fg">
                            <BellRing className="size-3" /> On
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                            <BellOff className="size-3" /> Off
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon-sm" asChild>
                            <Link
                              href={`/b/${branchId}/tests/${r.test.id}`}
                              title="Open"
                            >
                              <Pencil className="size-4" />
                            </Link>
                          </Button>
                          {canManage && (
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              onClick={() =>
                                setToDelete({
                                  id: r.test.id,
                                  name: r.test.name,
                                })
                              }
                              title="Delete"
                            >
                              <Trash2 className="size-4 text-destructive" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* Mobile cards */}
            <ul className="grid gap-2 p-3 md:hidden">
              {rows.map((r) => (
                <li
                  key={r.test.id}
                  className="rounded-lg border border-border-soft bg-card p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={`/b/${branchId}/tests/${r.test.id}`}
                      className="text-sm font-semibold text-foreground hover:underline"
                    >
                      {r.test.name}
                    </Link>
                    {r.test.notifyParents ? (
                      <BellRing className="size-4 text-success-fg" />
                    ) : (
                      <BellOff className="size-4 text-muted-foreground" />
                    )}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {r.class?.name}{" "}
                    {r.section ? ` · ${r.section.name}` : "· All sections"}{" "}
                    · {format(new Date(r.test.testDate), "PP")}
                  </p>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {r.subjects.length} subject
                    {r.subjects.length === 1 ? "" : "s"} ·{" "}
                    {r.recordedStudents}/{r.totalStudents} students recorded
                  </p>
                  {canManage && (
                    <div className="mt-3 flex gap-2">
                      <Button variant="outline" size="sm" asChild>
                        <Link href={`/b/${branchId}/tests/${r.test.id}`}>
                          Open
                        </Link>
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          setToDelete({
                            id: r.test.id,
                            name: r.test.name,
                          })
                        }
                      >
                        <Trash2 className="size-4" /> Delete
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
        </>
      )}

      <AlertDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this test?</AlertDialogTitle>
            <AlertDialogDescription>
              &ldquo;{toDelete?.name}&rdquo; will be hidden along with
              all recorded marks. This is reversible from the database
              but not from the UI.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMut.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                if (toDelete) deleteMut.mutate({ id: toDelete.id });
              }}
              disabled={deleteMut.isPending}
            >
              {deleteMut.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                "Delete"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function EmptyState({
  canManage,
  branchId,
}: {
  canManage: boolean;
  branchId: string;
}) {
  return (
    <div className="grid place-items-center gap-3 py-14 text-center">
      <div className="grid size-12 place-items-center rounded-full bg-primary-50 text-primary-600">
        <ClipboardCheck className="size-6" />
      </div>
      <div>
        <p className="text-sm font-semibold text-foreground">
          No tests yet
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          Click &ldquo;New test&rdquo; to create the first one.
        </p>
      </div>
      {canManage && (
        <Button variant="action" asChild>
          <Link href={`/b/${branchId}/tests/new`}>
            <Plus className="size-4" /> New test
          </Link>
        </Button>
      )}
    </div>
  );
}
