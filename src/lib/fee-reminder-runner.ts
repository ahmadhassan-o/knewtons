// Shared fee-reminder runner. Same code path is hit from both:
//   - tRPC communication.runFeeRemindersCron (manual "Run reminders now")
//   - /api/cron/fee-reminders (systemd / Vercel cron daily ping)
// Handles school + college-full-pay vouchers AND college installments.
// Anti-spam: skip if same voucher/installment got an auto_fee_reminder
// in the last 22 hours. Skips soft-deleted students (Phase J).
import { and, desc, eq, gte, inArray, isNull, or } from "drizzle-orm";
import type { db as dbType } from "@/db";
import { branches } from "@/db/schema/branches";
import { institutions } from "@/db/schema/institutions";
import { students, guardians, studentGuardians } from "@/db/schema/people";
import { vouchers, feeInstallments } from "@/db/schema/vouchers";
import {
  messages,
  messageTemplates,
  notificationSettings,
} from "@/db/schema/communications";
import { interpolateTemplate } from "@/lib/templates";
import { sendAutoTrigger } from "@/lib/auto-trigger-sender";

type Database = typeof dbType;

type GuardianInfo = {
  guardianId: string;
  firstName: string;
  lastName: string;
  phone: string;
};

const ANTI_SPAM_WINDOW_MS = 22 * 60 * 60 * 1000;

export type FeeReminderRunResult = {
  institutionsProcessed: number;
  vouchersFound: number;
  installmentsFound: number;
  remindersSent: number;
  skippedAntiSpam: number;
  errors: string[];
};

export async function runFeeReminders(opts: {
  db: Database;
  asOfDate?: Date;
  institutionIds?: string[];
}): Promise<FeeReminderRunResult> {
  const now = opts.asOfDate ?? new Date();
  const cutoff = new Date(now.getTime() - ANTI_SPAM_WINDOW_MS);

  const baseFilter = eq(notificationSettings.feeReminderEnabled, true);
  const settingsRows = await opts.db
    .select()
    .from(notificationSettings)
    .where(
      opts.institutionIds && opts.institutionIds.length > 0
        ? and(
            baseFilter,
            inArray(notificationSettings.institutionId, opts.institutionIds),
          )
        : baseFilter,
    );

  const result: FeeReminderRunResult = {
    institutionsProcessed: 0,
    vouchersFound: 0,
    installmentsFound: 0,
    remindersSent: 0,
    skippedAntiSpam: 0,
    errors: [],
  };

  for (const settings of settingsRows) {
    try {
      result.institutionsProcessed += 1;
      if (!settings.feeReminderTemplateId) continue;

      const [tpl] = await opts.db
        .select()
        .from(messageTemplates)
        .where(eq(messageTemplates.id, settings.feeReminderTemplateId))
        .limit(1);
      if (!tpl) continue;

      const [inst] = await opts.db
        .select({ name: institutions.name })
        .from(institutions)
        .where(eq(institutions.id, settings.institutionId))
        .limit(1);

      const target = new Date(now);
      target.setDate(target.getDate() + settings.feeReminderDaysBefore);
      const targetIso = target.toISOString().slice(0, 10);

      const voucherRows = await opts.db
        .select({
          voucher: vouchers,
          student: students,
          branch: branches,
        })
        .from(vouchers)
        .innerJoin(branches, eq(branches.id, vouchers.branchId))
        .innerJoin(students, eq(students.id, vouchers.studentId))
        .where(
          and(
            eq(branches.institutionId, settings.institutionId),
            eq(vouchers.planType, "full"),
            eq(vouchers.dueDate, targetIso),
            isNull(students.deletedAt),
            or(
              eq(vouchers.status, "issued"),
              eq(vouchers.status, "partially_paid"),
              eq(vouchers.status, "overdue"),
            )!,
          ),
        );
      result.vouchersFound += voucherRows.length;

      const installmentRowsRaw = await opts.db
        .select({
          installment: feeInstallments,
          voucher: vouchers,
          student: students,
          branch: branches,
        })
        .from(feeInstallments)
        .innerJoin(vouchers, eq(vouchers.id, feeInstallments.voucherId))
        .innerJoin(branches, eq(branches.id, vouchers.branchId))
        .innerJoin(students, eq(students.id, vouchers.studentId))
        .where(
          and(
            eq(branches.institutionId, settings.institutionId),
            eq(feeInstallments.dueDate, targetIso),
            isNull(students.deletedAt),
            or(
              eq(feeInstallments.status, "unpaid"),
              eq(feeInstallments.status, "overdue"),
            )!,
          ),
        );

      type InstallmentRow = (typeof installmentRowsRaw)[number];
      let installmentRows: InstallmentRow[] = installmentRowsRaw;
      if (settings.feeReminderInstallmentsOnly) {
        const earliestPerStudent = new Map<string, InstallmentRow>();
        for (const row of installmentRowsRaw) {
          const existing = earliestPerStudent.get(row.student.id);
          const rowDate = new Date(row.installment.dueDate as unknown as string);
          if (!existing) {
            earliestPerStudent.set(row.student.id, row);
          } else {
            const existingDate = new Date(existing.installment.dueDate as unknown as string);
            if (rowDate < existingDate) {
              earliestPerStudent.set(row.student.id, row);
            }
          }
        }
        installmentRows = Array.from(earliestPerStudent.values());
      }
      result.installmentsFound += installmentRows.length;

      if (voucherRows.length === 0 && installmentRows.length === 0) continue;

      const studentIds = Array.from(
        new Set([
          ...voucherRows.map((r) => r.student.id),
          ...installmentRows.map((r) => r.student.id),
        ]),
      );

      const recent = await opts.db
        .select({
          relatedEntityId: messages.relatedEntityId,
          relatedEntityType: messages.relatedEntityType,
          createdAt: messages.createdAt,
        })
        .from(messages)
        .where(
          and(
            eq(messages.institutionId, settings.institutionId),
            eq(messages.triggeredBy, "auto_fee_reminder"),
            gte(messages.createdAt, cutoff),
          ),
        )
        .orderBy(desc(messages.createdAt));
      const recentVoucherIds = new Set<string>();
      const recentInstallmentIds = new Set<string>();
      for (const r of recent) {
        if (!r.relatedEntityId) continue;
        if (r.relatedEntityType === "voucher") {
          recentVoucherIds.add(r.relatedEntityId);
        } else if (r.relatedEntityType === "fee_installment") {
          recentInstallmentIds.add(r.relatedEntityId);
        }
      }

      const guardianMap = await primaryGuardiansFor(opts.db, studentIds);

      for (const r of voucherRows) {
        if (recentVoucherIds.has(r.voucher.id)) {
          result.skippedAntiSpam += 1;
          continue;
        }
        const g = guardianMap.get(r.student.id);
        if (!g) continue;
        const body = interpolateTemplate(tpl.bodyTemplate, {
          studentName: `${r.student.firstName} ${r.student.lastName}`,
          parentName: `${g.firstName} ${g.lastName}`,
          voucherNumber: r.voucher.voucherNumber,
          amount: Number(r.voucher.payableAmount).toLocaleString("en-PK"),
          dueDate: r.voucher.dueDate,
          branchName: r.branch.name,
          schoolName: inst?.name ?? "",
          installmentNo: "",
          totalInstallments: "",
          psid: r.voucher.kuickpayId ?? "",
        });
        const ok = await sendAutoTrigger({
          db: opts.db,
          institutionId: settings.institutionId,
          branchId: r.branch.id,
          channel: settings.feeReminderChannel,
          recipientPhone: g.phone,
          recipientName: `${g.firstName} ${g.lastName}`,
          recipientType: "guardian",
          recipientId: g.guardianId,
          body,
          templateId: tpl.id,
          triggeredBy: "auto_fee_reminder",
          relatedEntityType: "voucher",
          relatedEntityId: r.voucher.id,
        });
        if (ok) result.remindersSent += 1;
      }

      for (const r of installmentRows) {
        if (recentInstallmentIds.has(r.installment.id)) {
          result.skippedAntiSpam += 1;
          continue;
        }
        const g = guardianMap.get(r.student.id);
        if (!g) continue;
        const body = interpolateTemplate(tpl.bodyTemplate, {
          studentName: `${r.student.firstName} ${r.student.lastName}`,
          parentName: `${g.firstName} ${g.lastName}`,
          voucherNumber: r.voucher.voucherNumber,
          amount: Number(r.installment.amount).toLocaleString("en-PK"),
          dueDate: r.installment.dueDate,
          branchName: r.branch.name,
          schoolName: inst?.name ?? "",
          installmentNo: String(r.installment.installmentNo),
          totalInstallments: String(r.voucher.totalInstallments),
          psid: r.installment.kuickpayPsid ?? "",
        });
        const ok = await sendAutoTrigger({
          db: opts.db,
          institutionId: settings.institutionId,
          branchId: r.branch.id,
          channel: settings.feeReminderChannel,
          recipientPhone: g.phone,
          recipientName: `${g.firstName} ${g.lastName}`,
          recipientType: "guardian",
          recipientId: g.guardianId,
          body,
          templateId: tpl.id,
          triggeredBy: "auto_fee_reminder",
          relatedEntityType: "fee_installment",
          relatedEntityId: r.installment.id,
        });
        if (ok) result.remindersSent += 1;
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      result.errors.push(`institution ${settings.institutionId}: ${msg}`);
      console.error(
        `[fee-reminders] institution ${settings.institutionId} failed`,
        e,
      );
    }
  }

  return result;
}

async function primaryGuardiansFor(
  database: Database,
  studentIds: string[],
): Promise<Map<string, GuardianInfo>> {
  const map = new Map<string, GuardianInfo>();
  if (studentIds.length === 0) return map;
  const rows = await database
    .select({
      studentId: studentGuardians.studentId,
      guardian: guardians,
    })
    .from(studentGuardians)
    .innerJoin(guardians, eq(guardians.id, studentGuardians.guardianId))
    .where(inArray(studentGuardians.studentId, studentIds));
  for (const r of rows) {
    const cur = map.get(r.studentId);
    if (!cur || r.guardian.isPrimaryContact) {
      map.set(r.studentId, {
        guardianId: r.guardian.id,
        firstName: r.guardian.firstName,
        lastName: r.guardian.lastName,
        phone: r.guardian.phonePrimary,
      });
    }
  }
  return map;
}