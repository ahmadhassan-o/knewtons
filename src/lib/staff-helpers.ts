// Staff helpers. Mirrors src/lib/student-helpers.ts in shape:
// stateless, takes a Drizzle handle, no implicit globals.
import { and, eq, like, max } from "drizzle-orm";
import type { DB } from "@/db";
import { staff } from "@/db/schema/people";

type DbOrTx = Parameters<Parameters<DB["transaction"]>[0]>[0] | DB;

// EMP-YYYY-NNNN, counter resets per (institution, year). Staff are
// rarer than students so we don't need per-day granularity here.
export async function generateStaffIdNumber(
  database: DbOrTx,
  institutionId: string,
  now: Date = new Date(),
): Promise<string> {
  const yyyy = now.getFullYear().toString();
  const prefix = `EMP-${yyyy}-`;

  const [row] = await database
    .select({ maxId: max(staff.staffIdNumber) })
    .from(staff)
    .where(
      and(
        eq(staff.institutionId, institutionId),
        like(staff.staffIdNumber, `${prefix}%`),
      ),
    );

  const last = row?.maxId ?? null;
  let next = 1;
  if (last) {
    const tail = last.slice(prefix.length);
    const parsed = Number.parseInt(tail, 10);
    if (Number.isFinite(parsed)) next = parsed + 1;
  }
  return `${prefix}${String(next).padStart(4, "0")}`;
}
