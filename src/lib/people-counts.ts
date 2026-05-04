// Tab-badge counts for /b/<branchId>/people/{students,staff,inquiries}.
// Three small COUNT(*) queries; cheap enough to run on every landing-page
// render. We deliberately don't memoise — the badges should reflect the
// latest state when the user lands.
import { and, count, eq, inArray } from "drizzle-orm";
import type { DB } from "@/db";
import { students, staff, admissionInquiries } from "@/db/schema/people";

export type PeopleTabCounts = {
  students: number;
  staff: number;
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
      .where(eq(students.branchId, branchId))
      .then((r) => r[0]),
    database
      .select({ n: count() })
      .from(staff)
      .where(
        and(eq(staff.institutionId, institutionId), eq(staff.branchId, branchId)),
      )
      .then((r) => r[0]),
    // Spec: "count of new + contacted status" — those are the rows that
    // need follow-up; admitted / rejected don't count toward the badge.
    database
      .select({ n: count() })
      .from(admissionInquiries)
      .where(
        and(
          eq(admissionInquiries.branchId, branchId),
          inArray(admissionInquiries.status, ["new", "contacted"] as const),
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
