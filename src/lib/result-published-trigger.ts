// Auto result-published dispatcher. Walks every exam_results row for
// the published exam, looks up the primary guardian per student,
// interpolates the configured template, and dispatches via the auto
// trigger sender with concurrency 5. Returns counts so the caller can
// audit-log the outcome.
import { eq, inArray } from "drizzle-orm";
import { db as dbType } from "@/db";
import { institutions } from "@/db/schema/institutions";
import { branches } from "@/db/schema/branches";
import { classes } from "@/db/schema/classes";
import { students, guardians, studentGuardians } from "@/db/schema/people";
import { exams, examResults } from "@/db/schema/exams";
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

export async function fireResultPublishedAlerts(input: {
  db: Database;
  institutionId: string;
  branchId: string;
  examId: string;
}): Promise<{ attempted: number; sent: number; failed: number }> {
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
      !settings.resultPublishedAlertEnabled ||
      !settings.resultPublishedTemplateId
    )
      return { attempted: 0, sent: 0, failed: 0 };

    const [tpl] = await input.db
      .select()
      .from(messageTemplates)
      .where(eq(messageTemplates.id, settings.resultPublishedTemplateId))
      .limit(1);
    if (!tpl || !tpl.isActive)
      return { attempted: 0, sent: 0, failed: 0 };

    const [exam] = await input.db
      .select()
      .from(exams)
      .where(eq(exams.id, input.examId))
      .limit(1);
    if (!exam) return { attempted: 0, sent: 0, failed: 0 };

    const resultRows = await input.db
      .select()
      .from(examResults)
      .where(eq(examResults.examId, input.examId));
    if (resultRows.length === 0)
      return { attempted: 0, sent: 0, failed: 0 };

    const studentIds = resultRows.map((r) => r.studentId);
    const studentRows = await input.db
      .select()
      .from(students)
      .where(inArray(students.id, studentIds));
    const studentById = new Map(studentRows.map((s) => [s.id, s]));

    const classIds = Array.from(
      new Set(resultRows.map((r) => r.classId)),
    );
    const classRows = classIds.length
      ? await input.db
          .select()
          .from(classes)
          .where(inArray(classes.id, classIds))
      : [];
    const classById = new Map(classRows.map((c) => [c.id, c]));

    const guardianRows = await input.db
      .select({ link: studentGuardians, guardian: guardians })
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

    const dispatches: AutoTriggerInput[] = [];
    for (const r of resultRows) {
      const student = studentById.get(r.studentId);
      const guardian = guardianByStudent.get(r.studentId);
      if (!student || !guardian) continue;
      // Phase J — skip soft-deleted students.
      if (student.deletedAt) continue;
      const klass = classById.get(r.classId);
      const body = interpolateTemplate(tpl.bodyTemplate, {
        studentName: `${student.firstName} ${student.lastName}`,
        parentName: `${guardian.firstName} ${guardian.lastName}`,
        examName: exam.name,
        percentage: Number(r.percentage).toFixed(2),
        grade: r.letterGrade ?? "—",
        position:
          r.positionInClass !== null ? String(r.positionInClass) : "—",
        branchName: branch?.name ?? "",
        schoolName: inst?.name ?? "",
        className: klass?.name ?? "",
      });
      dispatches.push({
        db: input.db,
        institutionId: input.institutionId,
        branchId: input.branchId,
        channel: settings.resultPublishedChannel,
        recipientPhone: guardian.phonePrimary,
        recipientName: `${guardian.firstName} ${guardian.lastName}`,
        recipientType: "guardian",
        recipientId: guardian.id,
        body,
        templateId: tpl.id,
        triggeredBy: "auto_result_published",
        relatedEntityType: "exam",
        relatedEntityId: input.examId,
      });
    }
    const { sent, failed } = await dispatchAutoTriggers(dispatches, 5);
    return { attempted: dispatches.length, sent, failed };
  } catch (e) {
    // eslint-disable-next-line no-console
    console.error("[result published trigger] failed", e);
    return { attempted: 0, sent: 0, failed: 0 };
  }
}
