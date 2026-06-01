// Create a class test. One step (the formal /exams flow is multi-step
// because it spans many classes; tests are deliberately lighter:
// always one class + optional section). Subject rows are dynamic — the
// total marks display auto-sums from them.
"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { GraduationCap } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SetupGate } from "@/components/branch/common/setup-gate";

type SubjectRow = {
  key: string;
  // When subjectId is non-empty, the row is a catalog pick; the
  // subjectName mirrors the chosen catalog entry. When subjectId is
  // empty string ("__custom"), the name field is free-text.
  subjectId: string;
  subjectName: string;
  maxMarks: number;
};

function rowKey() {
  return Math.random().toString(36).slice(2, 9);
}

function todayYmd(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export function ClassTestNewForm({ branchId }: { branchId: string }) {
  const router = useRouter();
  const [name, setName] = React.useState("");
  const [classId, setClassId] = React.useState("");
  const [sectionId, setSectionId] = React.useState("");
  const [testDate, setTestDate] = React.useState(todayYmd());
  const [notes, setNotes] = React.useState("");
  const [notifyParents, setNotifyParents] = React.useState(false);
  const [subjectRows, setSubjectRows] = React.useState<SubjectRow[]>([
    { key: rowKey(), subjectId: "", subjectName: "", maxMarks: 10 },
  ]);

  const classesQ = trpc.class.listForBranch.useQuery({
    branchId,
    includeInactive: false,
  });
  const classOptions = classesQ.data ?? [];
  const subjectsQ = trpc.subject.list.useQuery();
  const subjectCatalog = subjectsQ.data ?? [];

  const sectionsOfClass = React.useMemo(() => {
    if (!classId) return [];
    return classOptions.find((c) => c.id === classId)?.sections ?? [];
  }, [classId, classOptions]);

  const createMut = trpc.classTest.create.useMutation({
    onSuccess: (res) => {
      toast.success("Test created. Now enter marks.");
      router.push(`/b/${branchId}/tests/${res.test.id}`);
    },
    onError: (e) => toast.error(e.message),
  });

  function addSubject() {
    setSubjectRows((r) => [
      ...r,
      { key: rowKey(), subjectId: "", subjectName: "", maxMarks: 10 },
    ]);
  }

  function updateSubject(key: string, patch: Partial<SubjectRow>) {
    setSubjectRows((rows) =>
      rows.map((r) => (r.key === key ? { ...r, ...patch } : r)),
    );
  }

  function removeSubject(key: string) {
    setSubjectRows((rows) =>
      rows.length === 1 ? rows : rows.filter((r) => r.key !== key),
    );
  }

  const totalMarks = subjectRows.reduce((acc, r) => acc + (r.maxMarks || 0), 0);

  const valid =
    name.trim().length > 0 &&
    !!classId &&
    !!testDate &&
    subjectRows.every(
      (s) => s.subjectName.trim().length > 0 && s.maxMarks > 0,
    );

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || createMut.isPending) return;
    createMut.mutate({
      branchId,
      classId,
      sectionId: sectionId || null,
      name: name.trim(),
      testDate: new Date(testDate),
      notifyParents,
      notes: notes.trim() || null,
      subjects: subjectRows.map((s, idx) => ({
        subjectId: s.subjectId || null,
        subjectName: s.subjectName.trim(),
        maxMarks: s.maxMarks,
        displayOrder: idx,
      })),
    });
  }

  // Setup gate: can't create a test without at least one class to pick.
  const classesLoaded = !classesQ.isLoading;
  const hasClasses = classOptions.length > 0;

  if (classesLoaded && !hasClasses) {
    return (
      <div className="max-w-3xl">
        <div className="mb-4">
          <Button variant="ghost" size="sm" asChild>
            <Link href={`/b/${branchId}/tests`}>
              <ArrowLeft className="size-4" /> All tests
            </Link>
          </Button>
        </div>
        <SetupGate
          icon={<GraduationCap className="size-7" />}
          title="Add classes first"
          description="A class test needs a class to attach to. Set up your branch's classes before creating a test."
          primaryCta={{
            label: "Set up classes",
            href: `/b/${branchId}/settings/classes`,
          }}
        />
      </div>
    );
  }

  return (
    <div className="max-w-3xl">
      <div className="mb-4">
        <Button variant="ghost" size="sm" asChild>
          <Link href={`/b/${branchId}/tests`}>
            <ArrowLeft className="size-4" /> All tests
          </Link>
        </Button>
      </div>
      <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
        New class test
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Set up the test now — record marks after the paper has been
        checked.
      </p>

      <form onSubmit={submit} className="mt-6 grid gap-5">
        <section className="grid gap-4 rounded-xl border border-border-soft bg-card p-4">
          <FieldRow label="Test name" required>
            <Input
              placeholder='e.g. "Math Weekly Test - Week 4"'
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={120}
              required
            />
          </FieldRow>

          <div className="grid gap-4 md:grid-cols-2">
            <FieldRow label="Class" required>
              <select
                value={classId}
                onChange={(e) => {
                  setClassId(e.target.value);
                  setSectionId("");
                }}
                required
                className="h-9 w-full rounded-lg border border-input bg-card px-2 text-sm text-foreground"
              >
                <option value="" disabled>
                  Pick a class…
                </option>
                {classOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </FieldRow>
            <FieldRow
              label="Section"
              hint="Whole class if none selected"
            >
              <select
                value={sectionId}
                onChange={(e) => setSectionId(e.target.value)}
                disabled={!classId}
                className="h-9 w-full rounded-lg border border-input bg-card px-2 text-sm text-foreground disabled:opacity-50"
              >
                <option value="">— All sections —</option>
                {sectionsOfClass.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </FieldRow>
          </div>

          <FieldRow label="Test date" required>
            <Input
              type="date"
              value={testDate}
              onChange={(e) => setTestDate(e.target.value)}
              required
            />
          </FieldRow>
        </section>

        <section className="rounded-xl border border-border-soft bg-card">
          <header className="flex items-center justify-between border-b border-border-soft px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Subjects
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Add one row per subject. Total marks: {totalMarks}.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={addSubject}
            >
              <Plus className="size-4" /> Add subject
            </Button>
          </header>
          <ul className="grid gap-2 p-3">
            {subjectRows.map((row) => (
              <li
                key={row.key}
                className="grid items-end gap-2 md:grid-cols-[1fr_1fr_120px_auto]"
              >
                <FieldRow label="From catalog">
                  <select
                    value={row.subjectId}
                    onChange={(e) => {
                      const id = e.target.value;
                      const found = subjectCatalog.find((s) => s.id === id);
                      updateSubject(row.key, {
                        subjectId: id,
                        subjectName: found ? found.name : row.subjectName,
                      });
                    }}
                    className="h-9 w-full rounded-lg border border-input bg-card px-2 text-sm text-foreground"
                  >
                    <option value="">— Custom name —</option>
                    {subjectCatalog.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </FieldRow>
                <FieldRow label="Subject name" required>
                  <Input
                    value={row.subjectName}
                    onChange={(e) =>
                      updateSubject(row.key, { subjectName: e.target.value })
                    }
                    placeholder="e.g. Math"
                    maxLength={80}
                    required
                  />
                </FieldRow>
                <FieldRow label="Max marks" required>
                  <Input
                    type="number"
                    min={1}
                    max={1000}
                    value={row.maxMarks}
                    onChange={(e) =>
                      updateSubject(row.key, {
                        maxMarks: Number(e.target.value) || 0,
                      })
                    }
                    required
                  />
                </FieldRow>
                <div className="md:pb-[3px]">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => removeSubject(row.key)}
                    disabled={subjectRows.length === 1}
                    title="Remove subject"
                  >
                    <X className="size-4" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="grid gap-4 rounded-xl border border-border-soft bg-card p-4">
          <FieldRow
            label="Total marks"
            hint="Auto-summed from subjects"
          >
            <Input
              value={totalMarks}
              readOnly
              disabled
              className="bg-background-subtle"
            />
          </FieldRow>
          <label className="flex items-start gap-3 rounded-lg border border-border-soft bg-background-subtle p-3">
            <input
              type="checkbox"
              checked={notifyParents}
              onChange={(e) => setNotifyParents(e.target.checked)}
              className="mt-0.5 size-4 rounded border-input"
            />
            <span>
              <span className="block text-sm font-medium text-foreground">
                Notify parents
              </span>
              <span className="block text-xs text-muted-foreground">
                Send SMS / WhatsApp to each student&apos;s primary
                guardian when marks are recorded.
              </span>
            </span>
          </label>
          <FieldRow label="Notes" hint="Optional, max 500 chars">
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              maxLength={500}
              className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground"
              placeholder="Anything teachers or admins should remember about this test."
            />
          </FieldRow>
        </section>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="outline" type="button" asChild>
            <Link href={`/b/${branchId}/tests`}>Cancel</Link>
          </Button>
          <Button
            type="submit"
            variant="action"
            disabled={!valid || createMut.isPending}
          >
            {createMut.isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" /> Saving…
              </>
            ) : (
              "Save & enter marks"
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}

function FieldRow({
  label,
  required,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="grid gap-1.5">
      <span className="text-xs font-medium text-foreground">
        {label}
        {required && <span className="ml-0.5 text-destructive">*</span>}
      </span>
      {children}
      {hint && (
        <span className="text-[11px] text-muted-foreground">{hint}</span>
      )}
    </label>
  );
}
