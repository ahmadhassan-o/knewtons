// Default Pakistani-style templates. Seeded the first time a tenant
// completes onboarding (and idempotent on re-call — name uniqueness
// makes the second run a no-op via on-conflict-do-nothing). All
// is_system: true so the UI surfaces a "clone to edit" warning.
import { eq, and } from "drizzle-orm";
import { db as dbType } from "@/db";
import { messageTemplates } from "@/db/schema/communications";

type Database = typeof dbType;

type SystemTemplate = {
  name: string;
  category: "fee_reminder" | "attendance_alert" | "exam_result" | "welcome";
  channel: "sms" | "whatsapp";
  bodyTemplate: string;
};

const SYSTEM_TEMPLATES: SystemTemplate[] = [
  {
    name: "Fee Reminder (SMS)",
    category: "fee_reminder",
    channel: "sms",
    bodyTemplate:
      "Dear {{parentName}}, this is a reminder that {{studentName}}'s fee voucher #{{voucherNumber}} of Rs {{amount}} is due on {{dueDate}}. Please pay at the bank or via KuickPay. — {{branchName}}",
  },
  {
    name: "Fee Reminder (WhatsApp)",
    category: "fee_reminder",
    channel: "whatsapp",
    bodyTemplate: [
      "🎓 *{{branchName}} — Fee Reminder*",
      "",
      "Dear {{parentName}},",
      "{{studentName}}'s fee voucher *#{{voucherNumber}}* of *Rs {{amount}}* is due on *{{dueDate}}*.",
      "",
      "Please pay at the bank or via KuickPay before the due date.",
      "",
      "— {{schoolName}}",
    ].join("\n"),
  },
  {
    name: "Absence Alert (SMS)",
    category: "attendance_alert",
    channel: "sms",
    bodyTemplate:
      "Dear {{parentName}}, {{studentName}} was marked absent at {{branchName}} today ({{date}}). Please contact us if this is incorrect. — {{schoolName}}",
  },
  {
    name: "Exam Result (SMS)",
    category: "exam_result",
    channel: "sms",
    bodyTemplate:
      "Dear {{parentName}}, {{studentName}}'s {{examName}} result: {{percentage}}% ({{grade}}). Class position: {{position}}. — {{branchName}}",
  },
  {
    name: "Welcome (SMS)",
    category: "welcome",
    channel: "sms",
    bodyTemplate:
      "Welcome to {{branchName}}! {{studentName}}'s admission is confirmed. We look forward to a great year. — {{schoolName}}",
  },
];

export async function seedSystemTemplates(
  institutionId: string,
  db: Database,
): Promise<{ created: number; skipped: number }> {
  let created = 0;
  let skipped = 0;
  for (const tpl of SYSTEM_TEMPLATES) {
    const [existing] = await db
      .select({ id: messageTemplates.id })
      .from(messageTemplates)
      .where(
        and(
          eq(messageTemplates.institutionId, institutionId),
          eq(messageTemplates.name, tpl.name),
        ),
      )
      .limit(1);
    if (existing) {
      skipped += 1;
      continue;
    }
    await db.insert(messageTemplates).values({
      institutionId,
      branchId: null,
      name: tpl.name,
      category: tpl.category,
      channel: tpl.channel,
      bodyTemplate: tpl.bodyTemplate,
      isSystem: true,
    });
    created += 1;
  }
  return { created, skipped };
}
