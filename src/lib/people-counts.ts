// Tab-badge counts surfaced on /b/<branchId>/students (Active +
// Inquiries tabs) and the staff card on the dashboard. Three small
// COUNT(*) queries — cheap enough to run on every landing-page render
// so the badges always reflect the latest state.
import { and, count, eq, inArray, isNull } from "drizzle-orm";
import type { DB } from "@/db";
import { students, staff, admissionInquiries } from "@/db/schema/people";

export type PeopleTabCounts = {
  /** Enrolled students only — drives the "Active" tab badge. */
  students: number;
  /** Active staff (any employment status) in the branch. */
  staff: number;
  /**
   * In-flight inquiries — anything still in the funnel (new through
   * tested). Admitted / rejected / withdrew rows are excluded so the
   * tab badge reflects work-to-do rather than total history.
   */
  inquiries: number;
};

export async function getPeopleTabCounts(
  database: DB,
  branchId: string,
  institutionId: string,
): Promise<PeopleTabCounts> {
  const [studentsRow, staffRow, inquiriesRow] = await Promise.all([
    database
      .select({ n: count() })
      .from(students)
      .where(
        and(
          eq(students.branchId, branchId),
          eq(students.admissionStatus, "enrolled"),
          // Phase J: soft-deleted students aren't counted in the
          // active-tab badge.
          isNull(students.deletedAt),
        ),
      )
      .then((r) => r[0]),
    database
      .select({ n: count() })
      .from(staff)
      .where(
        and(
          eq(staff.institutionId, institutionId),
          eq(staff.branchId, branchId),
          isNull(staff.deletedAt),
        ),
      )
      .then((r) => r[0]),
    database
      .select({ n: count() })
      .from(admissionInquiries)
      .where(
        and(
          eq(admissionInquiries.branchId, branchId),
          inArray(
            admissionInquiries.status,
            ["new", "contacted", "test_scheduled", "tested"] as const,
          ),
        ),
      )
      .then((r) => r[0]),
  ]);

  return {
    students: Number(studentsRow?.n ?? 0),
    staff: Number(staffRow?.n ?? 0),
    inquiries: Number(inquiriesRow?.n ?? 0),
  };
}
