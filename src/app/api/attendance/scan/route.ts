// Public scan endpoint. Devices send:
//   POST /api/attendance/scan
//   Authorization: Bearer <api-key>
//   Content-Type: application/json
//   { studentId, eventType, timestamp? }
//
// We hash the bearer key, look up the device, then resolve the
// student's section to today's session (creating it on demand). If
// already marked we return 409 with the existing record so the device
// can treat the scan as idempotent.
//
// Rate limit: 1 call per device per second via an in-memory ring. This
// is intentionally small — scanners can buffer; we just don't want a
// runaway device hammering the DB. Distributed-deploy hardening
// (Redis-based limit) lives in Phase D.
import { NextRequest, NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { branches } from "@/db/schema/branches";
import { students } from "@/db/schema/people";
import { academicYears } from "@/db/schema/academics";
import {
  attendanceDevices,
  attendanceSessions,
  attendanceRecords,
} from "@/db/schema/attendance";
import { hashApiKey } from "@/lib/api-key";

// 1 req / sec / device, in-memory.
const lastSeen = new Map<string, number>();
const RATE_WINDOW_MS = 1000;
// 15-minute grace before a "present" mark becomes "late". Conservative
// default — branch-level configurability is a Phase D ask.
const LATE_THRESHOLD_MIN = 15;

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function err(status: number, message: string) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(req: NextRequest) {
  const auth = req.headers.get("authorization") ?? "";
  const match = auth.match(/^Bearer\s+(.+)$/i);
  if (!match) return err(401, "Missing bearer token");
  const plain = match[1].trim();
  if (!plain) return err(401, "Missing bearer token");

  const hashed = hashApiKey(plain);
  const [device] = await db
    .select()
    .from(attendanceDevices)
    .where(eq(attendanceDevices.apiKey, hashed))
    .limit(1);
  if (!device || !device.isActive) {
    return err(401, "Invalid or inactive API key");
  }

  // Per-device rate limit.
  const now = Date.now();
  const last = lastSeen.get(device.id) ?? 0;
  if (now - last < RATE_WINDOW_MS) {
    return NextResponse.json(
      { error: "Rate limit — try again in a moment" },
      { status: 429 },
    );
  }
  lastSeen.set(device.id, now);

  let body: {
    studentId?: unknown;
    timestamp?: unknown;
    eventType?: unknown;
  };
  try {
    body = await req.json();
  } catch {
    return err(400, "Invalid JSON body");
  }
  const studentIdOrGr = typeof body.studentId === "string" ? body.studentId : "";
  if (!studentIdOrGr) return err(400, "studentId required");
  const eventType = body.eventType;
  if (eventType !== "check_in" && eventType !== "check_out") {
    return err(400, "eventType must be check_in or check_out");
  }
  const ts =
    typeof body.timestamp === "string" ? new Date(body.timestamp) : new Date();
  if (Number.isNaN(ts.getTime())) return err(400, "Invalid timestamp");

  // Look up the student by id OR grNumber, scoped to the device's
  // branch. Try id first, fall back to grNumber.
  const studentSelect = {
    id: students.id,
    branchId: students.branchId,
    currentSectionId: students.currentSectionId,
    currentClassId: students.currentClassId,
  };
  let [target] = await db
    .select(studentSelect)
    .from(students)
    .where(
      and(
        eq(students.branchId, device.branchId),
        eq(students.id, studentIdOrGr),
        isNull(students.deletedAt),
      ),
    )
    .limit(1);
  if (!target) {
    [target] = await db
      .select(studentSelect)
      .from(students)
      .where(
        and(
          eq(students.branchId, device.branchId),
          eq(students.grNumber, studentIdOrGr),
          isNull(students.deletedAt),
        ),
      )
      .limit(1);
  }

  if (!target) return err(404, "Student not found in this branch");
  if (!target.currentSectionId || !target.currentClassId) {
    return err(409, "Student is not assigned to a section");
  }

  // Resolve today's session for the student's section, creating one if
  // needed.
  const today = isoDate(ts);
  const [branch] = await db
    .select({ id: branches.id, institutionId: branches.institutionId })
    .from(branches)
    .where(eq(branches.id, device.branchId))
    .limit(1);
  if (!branch) return err(500, "Branch missing");

  const [yearRow] = await db
    .select({ id: academicYears.id })
    .from(academicYears)
    .where(
      and(
        eq(academicYears.institutionId, branch.institutionId),
        eq(academicYears.isActive, true),
      ),
    )
    .limit(1);
  if (!yearRow) return err(409, "No active academic year");

  let session: typeof attendanceSessions.$inferSelect | undefined;
  const [existing] = await db
    .select()
    .from(attendanceSessions)
    .where(
      and(
        eq(attendanceSessions.sectionId, target.currentSectionId),
        eq(attendanceSessions.date, today),
      ),
    )
    .limit(1);
  if (existing) {
    session = existing;
  } else {
    // Pre-populate with the section's enrolled students so the session
    // looks the same whether started by a device or a teacher.
    const enrolled = await db
      .select({ id: students.id })
      .from(students)
      .where(
        and(
          eq(students.currentSectionId, target.currentSectionId),
          eq(students.admissionStatus, "enrolled"),
          isNull(students.deletedAt),
        ),
      );
    session = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(attendanceSessions)
        .values({
          branchId: device.branchId,
          classId: target.currentClassId!,
          sectionId: target.currentSectionId!,
          academicYearId: yearRow.id,
          date: today,
          markedByUserId: null,
        })
        .returning();
      if (enrolled.length > 0) {
        await tx.insert(attendanceRecords).values(
          enrolled.map((s) => ({
            sessionId: created.id,
            studentId: s.id,
            status: "not_marked" as const,
          })),
        );
      }
      return created;
    });
  }
  if (!session) return err(500, "Could not resolve session");

  // Already-marked? Return 409 with the existing record (idempotent).
  const [record] = await db
    .select()
    .from(attendanceRecords)
    .where(
      and(
        eq(attendanceRecords.sessionId, session.id),
        eq(attendanceRecords.studentId, target.id),
      ),
    )
    .limit(1);
  if (record && record.status !== "not_marked") {
    return NextResponse.json(
      {
        success: true,
        recordId: record.id,
        status: record.status,
        idempotent: true,
      },
      { status: 200 },
    );
  }

  // Determine status: present if check_in within grace window; late
  // otherwise. check_out is recorded as present (no separate model for
  // departures yet — Phase D candidate).
  const startOfDay = new Date(ts);
  startOfDay.setHours(8, 0, 0, 0);
  const minutesAfterStart = (ts.getTime() - startOfDay.getTime()) / 60000;
  const status =
    eventType === "check_in" && minutesAfterStart > LATE_THRESHOLD_MIN
      ? "late"
      : "present";

  const arrivalTime = `${String(ts.getHours()).padStart(2, "0")}:${String(ts.getMinutes()).padStart(2, "0")}:${String(ts.getSeconds()).padStart(2, "0")}`;

  const [updated] = await db
    .update(attendanceRecords)
    .set({
      status,
      arrivalTime,
      markedAt: ts,
      markedVia:
        device.deviceType === "biometric"
          ? "biometric"
          : device.deviceType === "rfid"
            ? "rfid"
            : "qr",
    })
    .where(
      and(
        eq(attendanceRecords.sessionId, session.id),
        eq(attendanceRecords.studentId, target.id),
      ),
    )
    .returning();

  // Touch device.last_synced_at so the UI shows fresh activity.
  await db
    .update(attendanceDevices)
    .set({ lastSyncedAt: new Date() })
    .where(eq(attendanceDevices.id, device.id));

  return NextResponse.json(
    {
      success: true,
      recordId: updated?.id,
      status,
      sessionId: session.id,
    },
    { status: 200 },
  );
}
