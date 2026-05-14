// Auto class-test results dispatcher. Walks every result row for a
// given class test, computes each student's per-subject + total score,
// and dispatches an SMS or WhatsApp to their primary guardian. Falls
// back to a hard-coded body when no template is configured — class
// tests are informal enough that asking the institution to author a
// template before they can record marks would be hostile UX.
import { eq, inArray } from "drizzle-orm";
import { db as dbType } from "@/db";
import { institutions } from "@/db/schema/institutions";
import { branches } from "@/db/schema/branches";
import { students, guardians, studentGuardians } from "@/db/schema/people";
import {
  classTests,
  classTestSubjects,
  classTestResults,
} from "@/db/schema/class-tests";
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

function formatDate(d: string): string {
  // testDate comes back as "YYYY-MM-DD". We don't pull date-fns in here
  // because the message format is deliberately simple — the receiver
  // is a parent on a feature phone reading SMS.
  return d;
}

function defaultBody(args: {
  studentName: string;
  testName: string;
  testDate: string;
  totalObtained: number | null;
  totalMax: number;
  subjectBreakdown: string;
  isAllAbsent: boolean;
  schoolName: string;
}): string {
  if (args.isAllAbsent) {
    return `Test absence: ${args.studentName} was absent for ${args.testName} on ${formatDate(args.testDate)}. — ${args.schoolName}`;
  }
  const obtainedLabel =
    args.totalObtained !== null ? args.totalObtained.toFixed(0) : "—";
  return `Test results: ${args.studentName} scored ${obtainedLabel}/${args.totalMax} in ${args.testName} on ${formatDate(args.testDate)}. ${args.subjectBreakdown ? "Subjects: " + args.subjectBreakdown + ". " : ""}— ${args.schoolName}`;
}

export async function fireClassTestNotifications(input: {
  db: Database;
  institutionId: string;
  branchId: string;
  classTestId: string;
  studentIds: string[];
}): Promise<{ attempted: number; sent: number; failed: number }> {
  try {
    if (input.studentIds.length === 0)
      return { attempted: 0, sent: 0, failed: 0 };

    const [test] = await input.db
      .select()
      .from(classTests)
      .where(eq(classTests.id, input.classTestId))
      .limit(1);
    if (!test || test.deletedAt)
      return { attempted: 0, sent: 0, failed: 0 };
    if (!test.notifyParents) return { attempted: 0, sent: 0, failed: 0 };

    const subjectRows = await input.db
      .select()
      .from(classTestSubjects)
      .where(eq(classTestSubjects.classTestId, input.classTestId));

    const resultRows = await input.db
      .select()
      .from(classTestResults)
      .where(eq(classTestResults.classTestId, input.classTestId));
    if (resultRows.length === 0)
      return { attempted: 0, sent: 0, failed: 0 };

    const subjectById = new Map(subjectRows.map((s) => [s.id, s]));

    // Resolve channel + template — class tests piggyback on the
    // exam_result template if one is configured (same intent: send a
    // parent a mark). Otherwise fall back to a hard-coded body.
    const [settings] = await input.db
      .select()
      .from(notificationSettings)
      .where(eq(notificationSettings.institutionId, input.institutionId))
      .limit(1);
    const channel: "sms" | "whatsapp" =
      settings?.resultPublishedChannel ?? "sms";
    let tpl: typeof messageTemplates.$inferSelect | null = null;
    if (settings?.resultPublishedTemplateId) {
      const [row] = await input.db
        .select()
        .from(messageTemplates)
        .where(eq(messageTemplates.id, settings.resultPublishedTemplateId))
        .limit(1);
      tpl = row && row.isActive ? row : null;
    }

    // Hydrate students + their primary guardians.
    const studentRows = await input.db
      .select()
      .from(students)
      .where(
        inArray(students.id, input.studentIds),
      );
    const studentById = new Map(
      studentRows
        .filter((s) => !s.deletedAt)
        .map((s) => [s.id, s]),
    );

    const guardianRows = await input.db
      .select({ link: studentGuardians, guardian: guardians })
      .from(studentGuardians)
      .innerJoin(guardians, eq(guardians.id, studentGuardians.guardianId))
      .where(inArray(studentGuardians.studentId, input.studentIds));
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

    // Group results by student so each parent gets exactly one message.
    const resultsByStudent = new Map<string, typeof resultRows>();
    for (const r of resultRows) {
      const arr = resultsByStudent.get(r.studentId) ?? [];
      arr.push(r);
      resultsByStudent.set(r.studentId, arr);
    }

    const dispatches: AutoTriggerInput[] = [];
    for (const studentId of input.studentIds) {
      const student = studentById.get(studentId);
      const guardian = guardianByStudent.get(studentId);
      if (!student || !guardian) continue;
      const myResults = resultsByStudent.get(studentId) ?? [];
      if (myResults.length === 0) continue;

      const isAllAbsent =
        myResults.length > 0 && myResults.every((r) => r.isAbsent);

      let totalObtained: number | null = 0;
      let totalMax = 0;
      const breakdown: string[] = [];
      let anyEntered = false;
      for (const r of myResults) {
        const subj = subjectById.get(r.classTestSubjectId);
        if (!subj) continue;
        totalMax += subj.maxMarks;
        if (r.isAbsent) {
          breakdown.push(`${subj.subjectName}: AB`);
          continue;
        }
        if (r.marksObtained !== null) {
          const marks = Number(r.marksObtained);
          totalObtained = (totalObtained ?? 0) + marks;
          breakdown.push(
            `${subj.subjectName}: ${marks % 1 === 0 ? marks.toFixed(0) : marks.toFixed(2)}/${subj.maxMarks}`,
          );
          anyEntered = true;
        }
      }
      if (!anyEntered) totalObtained = null;

      const studentName = `${student.firstName} ${student.lastName}`;
      const body = tpl
        ? interpolateTemplate(tpl.bodyTemplate, {
            studentName,
            parentName: `${guardian.firstName} ${guardian.lastName}`,
            examName: test.name,
            percentage:
              totalObtained !== null && totalMax > 0
                ? ((totalObtained / totalMax) * 100).toFixed(2)
                : "—",
            grade: "—",
            position: "—",
            branchName: branch?.name ?? "",
            schoolName: inst?.name ?? "",
            className: "",
          })
        : defaultBody({
            studentName,
            testName: test.name,
            testDate: test.testDate,
            totalObtained,
            totalMax,
            subjectBreakdown: breakdown.join(", "),
            isAllAbsent,
            schoolName: inst?.name ?? branch?.name ?? "Your school",
          });

      dispatches.push({
        db: input.db,
        institutionId: input.institutionId,
        branchId: input.branchId,
        channel,
        recipientPhone: guardian.phonePrimary,
        recipientName: `${guardian.firstName} ${guardian.lastName}`,
        recipientType: "guardian",
        recipientId: guardian.id,
        body,
        templateId: tpl?.id ?? null,
        triggeredBy: "auto_class_test_result",
        relatedEntityType: "class_test",
        relatedEntityId: input.classTestId,
      });
    }
    const { sent, failed } = await dispatchAutoTriggers(dispatches, 5);
    return { attempted: dispatches.length, sent, failed };
  } catch (e) {
    // eslint-disable-next-line no-console
    console.error("[class test trigger] failed", e);
    return { attempted: 0, sent: 0, failed: 0 };
  }
}

