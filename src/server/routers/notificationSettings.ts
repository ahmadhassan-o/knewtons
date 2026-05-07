// Per-institution toggles for the four automated message triggers.
// `get` lazily creates the row with seed defaults so the settings
// page never has to handle "no row yet" state.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { router, tenantProcedure } from "../trpc";
import {
  notificationSettings,
  messageTemplates,
} from "@/db/schema/communications";
import { requirePermission, type Role } from "@/lib/permissions";
import { logAction } from "@/lib/audit";

const channelEnum = z.enum(["sms", "whatsapp"]);

async function ensureRow(
  database: typeof import("@/db").db,
  institutionId: string,
) {
  const [existing] = await database
    .select()
    .from(notificationSettings)
    .where(eq(notificationSettings.institutionId, institutionId))
    .limit(1);
  if (existing) return existing;
  const [created] = await database
    .insert(notificationSettings)
    .values({ institutionId })
    .onConflictDoNothing()
    .returning();
  if (created) return created;
  // Race: another request created the row first. Re-read.
  const [row] = await database
    .select()
    .from(notificationSettings)
    .where(eq(notificationSettings.institutionId, institutionId))
    .limit(1);
  if (!row) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  return row;
}

async function validateTemplateOrNull(
  database: typeof import("@/db").db,
  institutionId: string,
  templateId: string | null,
  expectedChannel: "sms" | "whatsapp",
): Promise<void> {
  if (!templateId) return;
  const [tpl] = await database
    .select({
      id: messageTemplates.id,
      channel: messageTemplates.channel,
      institutionId: messageTemplates.institutionId,
      isActive: messageTemplates.isActive,
    })
    .from(messageTemplates)
    .where(
      and(
        eq(messageTemplates.id, templateId),
        eq(messageTemplates.institutionId, institutionId),
      ),
    )
    .limit(1);
  if (!tpl)
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Template not found.",
    });
  if (!tpl.isActive)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Template is inactive — pick an active one.",
    });
  if (tpl.channel !== "multi" && tpl.channel !== expectedChannel) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Template channel (${tpl.channel}) doesn't match the configured ${expectedChannel} channel.`,
    });
  }
}

export const notificationSettingsRouter = router({
  get: tenantProcedure.query(async ({ ctx }) => {
    requirePermission(
      ctx.currentMembership.role as Role,
      "manage_communications",
    );
    return ensureRow(ctx.db, ctx.currentInstitution.id);
  }),

  update: tenantProcedure
    .input(
      z.object({
        feeReminderEnabled: z.boolean().optional(),
        feeReminderDaysBefore: z.number().int().min(0).max(60).optional(),
        feeReminderTemplateId: z.string().min(1).nullable().optional(),
        feeReminderChannel: channelEnum.optional(),
        absenceAlertEnabled: z.boolean().optional(),
        absenceAlertTemplateId: z.string().min(1).nullable().optional(),
        absenceAlertChannel: channelEnum.optional(),
        resultPublishedAlertEnabled: z.boolean().optional(),
        resultPublishedTemplateId: z.string().min(1).nullable().optional(),
        resultPublishedChannel: channelEnum.optional(),
        welcomeEnabled: z.boolean().optional(),
        welcomeTemplateId: z.string().min(1).nullable().optional(),
        welcomeChannel: channelEnum.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(
        ctx.currentMembership.role as Role,
        "manage_communications",
      );
      const cur = await ensureRow(ctx.db, ctx.currentInstitution.id);

      const nextFeeChannel =
        input.feeReminderChannel ?? cur.feeReminderChannel;
      const nextAbsenceChannel =
        input.absenceAlertChannel ?? cur.absenceAlertChannel;
      const nextResultChannel =
        input.resultPublishedChannel ?? cur.resultPublishedChannel;
      const nextWelcomeChannel =
        input.welcomeChannel ?? cur.welcomeChannel;

      // Per-trigger template / channel matching.
      if (input.feeReminderTemplateId !== undefined) {
        await validateTemplateOrNull(
          ctx.db,
          ctx.currentInstitution.id,
          input.feeReminderTemplateId,
          nextFeeChannel,
        );
      }
      if (input.absenceAlertTemplateId !== undefined) {
        await validateTemplateOrNull(
          ctx.db,
          ctx.currentInstitution.id,
          input.absenceAlertTemplateId,
          nextAbsenceChannel,
        );
      }
      if (input.resultPublishedTemplateId !== undefined) {
        await validateTemplateOrNull(
          ctx.db,
          ctx.currentInstitution.id,
          input.resultPublishedTemplateId,
          nextResultChannel,
        );
      }
      if (input.welcomeTemplateId !== undefined) {
        await validateTemplateOrNull(
          ctx.db,
          ctx.currentInstitution.id,
          input.welcomeTemplateId,
          nextWelcomeChannel,
        );
      }

      const [updated] = await ctx.db
        .update(notificationSettings)
        .set({
          ...(input.feeReminderEnabled !== undefined
            ? { feeReminderEnabled: input.feeReminderEnabled }
            : {}),
          ...(input.feeReminderDaysBefore !== undefined
            ? { feeReminderDaysBefore: input.feeReminderDaysBefore }
            : {}),
          ...(input.feeReminderTemplateId !== undefined
            ? { feeReminderTemplateId: input.feeReminderTemplateId }
            : {}),
          ...(input.feeReminderChannel !== undefined
            ? { feeReminderChannel: input.feeReminderChannel }
            : {}),
          ...(input.absenceAlertEnabled !== undefined
            ? { absenceAlertEnabled: input.absenceAlertEnabled }
            : {}),
          ...(input.absenceAlertTemplateId !== undefined
            ? { absenceAlertTemplateId: input.absenceAlertTemplateId }
            : {}),
          ...(input.absenceAlertChannel !== undefined
            ? { absenceAlertChannel: input.absenceAlertChannel }
            : {}),
          ...(input.resultPublishedAlertEnabled !== undefined
            ? {
                resultPublishedAlertEnabled:
                  input.resultPublishedAlertEnabled,
              }
            : {}),
          ...(input.resultPublishedTemplateId !== undefined
            ? {
                resultPublishedTemplateId: input.resultPublishedTemplateId,
              }
            : {}),
          ...(input.resultPublishedChannel !== undefined
            ? { resultPublishedChannel: input.resultPublishedChannel }
            : {}),
          ...(input.welcomeEnabled !== undefined
            ? { welcomeEnabled: input.welcomeEnabled }
            : {}),
          ...(input.welcomeTemplateId !== undefined
            ? { welcomeTemplateId: input.welcomeTemplateId }
            : {}),
          ...(input.welcomeChannel !== undefined
            ? { welcomeChannel: input.welcomeChannel }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(notificationSettings.id, cur.id))
        .returning();

      await logAction({
        ctx,
        action: "notification_settings.updated",
        entityType: "notification_settings",
        entityId: cur.id,
      });

      return updated;
    }),
});
