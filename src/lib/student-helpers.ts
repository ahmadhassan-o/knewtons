// Student / guardian helpers used by the admissions and academic flows.
// Kept thin and stateless: each helper takes a Drizzle handle (db or tx)
// and returns a value or throws — no implicit globals, no I/O outside
// the passed handle. The callers (tRPC procedures) own the transaction.
import { and, eq, like, max } from "drizzle-orm";
import type { DB } from "@/db";
import { branches } from "@/db/schema/branches";
import { students, studentGuardians } from "@/db/schema/people";

// Drizzle's transaction handle (`tx`) and the top-level `db` share the same
// query-builder surface but their TS types differ. We use this alias so
// helpers can be called from either context without type pain.
type DbOrTx = Parameters<Parameters<DB["transaction"]>[0]>[0] | DB;

// Pakistani CNIC and B-Form: 5 digits — 7 digits — 1 check digit. The
// hyphens are part of the canonical format on the printed cards. We
// accept only that format; the UI is expected to strip whitespace before
// submitting.
const ID_RE = /^\d{5}-\d{7}-\d$/;

export function validateCNIC(cnic: string): boolean {
  return ID_RE.test(cnic);
}

export function validateBForm(bform: string): boolean {
  return ID_RE.test(bform);
}

// Generate the next available GR (General Register) number for an
// institution. Format is GR-YYYYMMDD-NNNN with a 4-digit zero-padded
// counter that resets per (institution, day). We scan all branches under
// the institution because GR numbers are institution-unique even though
// the students table only stores branch_id.
//
// Concurrent admissions on the same day for the same institution race
// here; the helper is best-effort. Under heavy contention duplicates are
// theoretically possible — but the per-day counter holds 10k slots which
// is enough headroom for the foreseeable load.
export async function generateGRNumber(
  database: DbOrTx,
  institutionId: string,
  now: Date = new Date(),
): Promise<string> {
  const yyyy = now.getFullYear().toString();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const datePart = `${yyyy}${mm}${dd}`;
  const prefix = `GR-${datePart}-`;

  const [row] = await database
    .select({ maxGr: max(students.grNumber) })
    .from(students)
    .innerJoin(branches, eq(branches.id, students.branchId))
    .where(
      and(
        eq(branches.institutionId, institutionId),
        like(students.grNumber, `${prefix}%`),
      ),
    );

  const last = row?.maxGr ?? null;
  let next = 1;
  if (last) {
    const tail = last.slice(prefix.length);
    const parsed = Number.parseInt(tail, 10);
    if (Number.isFinite(parsed)) next = parsed + 1;
  }
  return `${prefix}${String(next).padStart(4, "0")}`;
}

// Sibling = any other student that shares at least one guardian with the
// given student. Used by the (future) sibling-discount logic. Returns
// the other-student IDs only, deduplicated. Self is never returned.
export async function detectSiblings(
  database: DB,
  studentId: string,
): Promise<string[]> {
  const guardianRows = await database
    .select({ guardianId: studentGuardians.guardianId })
    .from(studentGuardians)
    .where(eq(studentGuardians.studentId, studentId));
  if (guardianRows.length === 0) return [];

  const siblingSet = new Set<string>();
  for (const { guardianId } of guardianRows) {
    const linked = await database
      .select({ studentId: studentGuardians.studentId })
      .from(studentGuardians)
      .where(eq(studentGuardians.guardianId, guardianId));
    for (const row of linked) {
      if (row.studentId !== studentId) siblingSet.add(row.studentId);
    }
  }
  return [...siblingSet];
}

// Next available roll number in a section. We pick max(roll_number) + 1
// across all currently-enrolled students in that section. Holes in the
// numbering (from withdrawn students) are not reused — that matches the
// way principals reason about roll numbers in the field.
export async function nextRollNumber(
  database: DbOrTx,
  sectionId: string,
): Promise<number> {
  const [row] = await database
    .select({ maxRoll: max(students.rollNumber) })
    .from(students)
    .where(eq(students.currentSectionId, sectionId));
  return (row?.maxRoll ?? 0) + 1;
}
