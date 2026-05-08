// Auto absence-alert dispatcher. Called after a session is locked.
// Fans messages to the primary guardian of every student whose record
// is `absent` (not `excused`, not `late`). Concurrency capped at 5
// inside dispatchAutoTriggers.
import { and, eq, inArray } from "drizzle-orm";
import { db as dbType } from "@/db";
import { institutions } from "@/db/schema/institutions";
import { branches } from "@/db/schema/branches";
import { students, guardians, studentGuardians } from "@/db/schema/people";
import {
  attendanceSessions,
  attendanceRecords,
} from "@/db/schema/attendance";
import {
  notificationSettings,
  messageTemplates,
} from "@/db/schema/communications";
import { interpolateTemplate } from "@/lib/templates";
import {
  dispatchAutoTriggers,
  type AutoTriggerInput,
} from "@/lib/auto-trigger-sender";

type Database = typeof dbType;

export async function fireAbsenceAlerts(input: {
  db: Database;
  institutionId: string;
  branchId: string;
  sessionId: string;
}): Promise<void> {
  try {
    const [settings] = await input.db
      .select()
      .from(notificationSettings)
      .where(
        eq(notificationSettings.institutionId, input.institutionId),
      )
      .limit(1);
    if (
      !settings ||
      !settings.absenceAlertEnabled ||
      !settings.absenceAlertTemplateId
    )
      return;

    const [tpl] = await input.db
      .select()
      .from(messageTemplates)
      .where(eq(messageTemplates.id, settings.absenceAlertTemplateId))
      .limit(1);
    if (!tpl || !tpl.isActive) return;

    const [session] = await input.db
      .select()
      .from(attendanceSessions)
      .where(eq(attendanceSessions.id, input.sessionId))
      .limit(1);
    if (!session) return;

    const absentRecords = await input.db
      .select({
        studentId: attendanceRecords.studentId,
      })
      .from(attendanceRecords)
      .where(
        and(
          eq(attendanceRecords.sessionId, input.sessionId),
          eq(attendanceRecords.status, "absent"),
        ),
      );
    if (absentRecords.length === 0) return;

    const studentIds = absentRecords.map((r) => r.studentId);
    const studentRows = await input.db
      .select()
      .from(students)
      .where(inArray(students.id, studentIds));

    const guardianRows = await input.db
      .select({
        link: studentGuardians,
        guardian: guardians,
      })
      .from(studentGuardians)
      .innerJoin(guardians, eq(guardians.id, studentGuardians.guardianId))
      .where(inArray(studentGuardians.studentId, studentIds));
    const guardianByStudent = new Map<
      string,
      (typeof guardianRows)[number]["guardian"]
    >();
    for (const r of guardianRows) {
      const cur = guardianByStudent.get(r.link.studentId);
      if (!cur || r.guardian.isPrimaryContact) {
        guardianByStudent.set(r.link.studentId, r.guardian);
      }
    }

    const [branch] = await input.db
      .select({ name: branches.name })
      .from(branches)
      .where(eq(branches.id, input.branchId))
      .limit(1);
    const [inst] = await input.db
      .select({ name: institutions.name })
      .from(institutions)
      .where(eq(institutions.id, input.institutionId))
      .limit(1);

    const dateLabel = new Date(
      session.date as unknown as string,
    ).toLocaleDateString("en-PK", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });

    const dispatches: AutoTriggerInput[] = [];
    for (const student of studentRows) {
      // Phase J — skip soft-deleted students. Their attendance rows
      // exist for the audit trail but the parents shouldn't receive
      // alerts for an archived child.
      if (student.deletedAt) continue;
      const guardian = guardianByStudent.get(student.id);
      if (!guardian) continue;
      const body = interpolateTemplate(tpl.bodyTemplate, {
        studentName: `${student.firstName} ${student.lastName}`,
        parentName: `${guardian.firstName} ${guardian.lastName}`,
        date: dateLabel,
        branchName: branch?.name ?? "",
        schoolName: inst?.name ?? "",
      });
      dispatches.push({
        db: input.db,
        institutionId: input.institutionId,
        branchId: input.branchId,
        channel: settings.absenceAlertChannel,
        recipientPhone: guardian.phonePrimary,
        recipientName: `${guardian.firstName} ${guardian.lastName}`,
        recipientType: "guardian",
        recipientId: guardian.id,
        body,
        templateId: tpl.id,
        triggeredBy: "auto_absence_alert",
        relatedEntityType: "attendance_session",
        relatedEntityId: input.sessionId,
      });
    }
    await dispatchAutoTriggers(dispatches, 5);
  } catch (e) {
    // eslint-disable-next-line no-console
    console.error("[absence trigger] failed", e);
  }
}
