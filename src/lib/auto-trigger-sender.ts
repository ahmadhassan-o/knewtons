// Server-only helper used by the four automated triggers (welcome,
// absence alert, result published, fee reminder). Wraps a single
// recipient send: normalize phone, call the right provider, insert a
// messages row. Failures are caught + logged; the caller never throws
// because of a comms failure.
import { db as dbType } from "@/db";
import { messages } from "@/db/schema/communications";
import { sendSms } from "@/lib/sms";
import { sendWhatsApp } from "@/lib/whatsapp";
import {
  estimateSmsCost,
  estimateWhatsAppCost,
  formatPakistaniPhone,
} from "@/lib/sms-cost";

type Database = typeof dbType;

export type AutoTriggerInput = {
  db: Database;
  institutionId: string;
  branchId: string | null;
  channel: "sms" | "whatsapp";
  recipientPhone: string;
  recipientName: string | null;
  recipientType: "guardian" | "staff" | "custom";
  recipientId?: string | null;
  body: string;
  templateId?: string | null;
  triggeredBy: string;
  relatedEntityType?: string | null;
  relatedEntityId?: string | null;
};

export async function sendAutoTrigger(
  input: AutoTriggerInput,
): Promise<boolean> {
  try {
    const phone = formatPakistaniPhone(input.recipientPhone);
    if (!phone) {
      await input.db.insert(messages).values({
        institutionId: input.institutionId,
        branchId: input.branchId,
        templateId: input.templateId ?? null,
        channel: input.channel,
        recipientType: input.recipientType,
        recipientId: input.recipientId ?? null,
        recipientPhone: input.recipientPhone || "(none)",
        recipientName: input.recipientName,
        body: input.body,
        status: "failed",
        errorMessage: "No valid phone number",
        triggeredBy: input.triggeredBy,
        relatedEntityType: input.relatedEntityType ?? null,
        relatedEntityId: input.relatedEntityId ?? null,
      });
      return false;
    }
    const cost =
      input.channel === "sms"
        ? estimateSmsCost(input.body)
        : estimateWhatsAppCost();
    const result =
      input.channel === "sms"
        ? await sendSms({ to: phone, body: input.body })
        : await sendWhatsApp({ to: phone, body: input.body });
    await input.db.insert(messages).values({
      institutionId: input.institutionId,
      branchId: input.branchId,
      templateId: input.templateId ?? null,
      channel: input.channel,
      recipientType: input.recipientType,
      recipientId: input.recipientId ?? null,
      recipientPhone: phone,
      recipientName: input.recipientName,
      body: input.body,
      status: result.status,
      providerMessageId: result.providerMessageId,
      errorMessage: result.errorMessage ?? null,
      costEstimate: cost.toFixed(4),
      triggeredBy: input.triggeredBy,
      relatedEntityType: input.relatedEntityType ?? null,
      relatedEntityId: input.relatedEntityId ?? null,
      sentAt:
        result.status === "sent" || result.status === "console_logged"
          ? new Date()
          : null,
    });
    return result.status !== "failed";
  } catch (e) {
    // eslint-disable-next-line no-console
    console.error("[auto-trigger]", input.triggeredBy, e);
    return false;
  }
}

// Process a list of trigger payloads with a small concurrency limit.
// Used by the result-published + absence-alert triggers so a 200-
// student class doesn't stampede the provider.
export async function dispatchAutoTriggers(
  inputs: AutoTriggerInput[],
  concurrency = 5,
): Promise<{ sent: number; failed: number }> {
  let cursor = 0;
  let sent = 0;
  let failed = 0;
  async function worker() {
    while (cursor < inputs.length) {
      const i = cursor;
      cursor += 1;
      const input = inputs[i];
      const ok = await sendAutoTrigger(input);
      if (ok) sent += 1;
      else failed += 1;
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(concurrency, inputs.length) }, () =>
      worker(),
    ),
  );
  return { sent, failed };
}
