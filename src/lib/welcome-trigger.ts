// Auto-welcome dispatcher. Reads settings, looks up the primary
// guardian, interpolates the template, and fires through the central
// auto-trigger sender. Wrapped in try/catch by the caller so admission
// never fails because of a comms hiccup.
import { eq } from "drizzle-orm";
import { db as dbType } from "@/db";
import { institutions } from "@/db/schema/institutions";
import { branches } from "@/db/schema/branches";
import { students, guardians, studentGuardians } from "@/db/schema/people";
import {
  notificationSettings,
  messageTemplates,
} from "@/db/schema/communications";
import { interpolateTemplate } from "@/lib/templates";
import { sendAutoTrigger } from "@/lib/auto-trigger-sender";

type Database = typeof dbType;

export async function fireWelcomeTrigger(input: {
  db: Database;
  institutionId: string;
  branchId: string;
  studentId: string;
}): Promise<void> {
  try {
    const [settings] = await input.db
      .select()
      .from(notificationSettings)
      .where(
        eq(notificationSettings.institutionId, input.institutionId),
      )
      .limit(1);
    if (!settings || !settings.welcomeEnabled || !settings.welcomeTemplateId)
      return;

    const [tpl] = await input.db
      .select()
      .from(messageTemplates)
      .where(eq(messageTemplates.id, settings.welcomeTemplateId))
      .limit(1);
    if (!tpl || !tpl.isActive) return;

    const [student] = await input.db
      .select()
      .from(students)
      .where(eq(students.id, input.studentId))
      .limit(1);
    if (!student) return;
    // Phase J — never fire welcome for an archived (soft-deleted)
    // student. Restoring them does not retroactively trigger this.
    if (student.deletedAt) return;

    const guardianRows = await input.db
      .select({ guardian: guardians })
      .from(studentGuardians)
      .innerJoin(guardians, eq(guardians.id, studentGuardians.guardianId))
      .where(eq(studentGuardians.studentId, input.studentId));
    const primary =
      guardianRows.find((r) => r.guardian.isPrimaryContact) ??
      guardianRows[0];
    if (!primary) return;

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

    const body = interpolateTemplate(tpl.bodyTemplate, {
      studentName: `${student.firstName} ${student.lastName}`,
      parentName: `${primary.guardian.firstName} ${primary.guardian.lastName}`,
      branchName: branch?.name ?? "",
      schoolName: inst?.name ?? "",
    });

    await sendAutoTrigger({
      db: input.db,
      institutionId: input.institutionId,
      branchId: input.branchId,
      channel: settings.welcomeChannel,
      recipientPhone: primary.guardian.phonePrimary,
      recipientName: `${primary.guardian.firstName} ${primary.guardian.lastName}`,
      recipientType: "guardian",
      recipientId: primary.guardian.id,
      body,
      templateId: tpl.id,
      triggeredBy: "auto_welcome",
      relatedEntityType: "student",
      relatedEntityId: input.studentId,
    });
  } catch (e) {
    // eslint-disable-next-line no-console
    console.error("[welcome trigger] failed", e);
  }
}
