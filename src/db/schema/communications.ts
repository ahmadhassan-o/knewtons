// Phase E — Parent communications. Three tables:
//
//   message_templates       — reusable bodies with {{variable}} interpolation.
//                             System defaults seeded per-tenant on onboarding;
//                             admins clone before editing.
//   messages                — every send attempt (manual or auto-trigger),
//                             with provider id + status snapshot. Append-only;
//                             retries create a fresh row.
//   notification_settings   — per-institution config for the four automated
//                             triggers (fee reminder / absence alert / result
//                             published / welcome).
//
// Email is intentionally absent — admins typically don't have parent
// email addresses; SMS + WhatsApp via Twilio are the channels Pakistani
// schools actually use.
import {
  pgTable,
  text,
  timestamp,
  boolean,
  integer,
  pgEnum,
  numeric,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createId } from "@paralleldrive/cuid2";
import { institutions } from "./institutions";
import { branches } from "./branches";
import { users } from "./auth";

export const messageCategoryEnum = pgEnum("message_category", [
  "fee_reminder",
  "attendance_alert",
  "exam_result",
  "welcome",
  "general",
  "custom",
]);

export const messageChannelEnum = pgEnum("message_channel", [
  "sms",
  "whatsapp",
  "multi",
]);

// Send-time channel — narrower than the template's tri-state because
// "multi" templates split into one or the other at send time.
export const messageSendChannelEnum = pgEnum("message_send_channel", [
  "sms",
  "whatsapp",
]);

export const messageStatusEnum = pgEnum("message_status", [
  "queued",
  "sent",
  "delivered",
  "failed",
  "console_logged",
]);

export const messageRecipientTypeEnum = pgEnum("message_recipient_type", [
  "guardian",
  "staff",
  "custom",
]);

export const messageTemplates = pgTable(
  "message_templates",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    institutionId: text("institution_id")
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    branchId: text("branch_id").references(() => branches.id, {
      onDelete: "cascade",
    }),
    name: text("name").notNull(),
    category: messageCategoryEnum("category").notNull(),
    channel: messageChannelEnum("channel").notNull(),
    bodyTemplate: text("body_template").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    isSystem: boolean("is_system").notNull().default(false),
    createdByUserId: text("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("message_templates_institution_name_uniq").on(
      table.institutionId,
      table.name,
    ),
  ],
);

export const messages = pgTable(
  "messages",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    institutionId: text("institution_id")
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    branchId: text("branch_id").references(() => branches.id, {
      onDelete: "set null",
    }),
    templateId: text("template_id").references(() => messageTemplates.id, {
      onDelete: "set null",
    }),
    channel: messageSendChannelEnum("channel").notNull(),
    recipientType: messageRecipientTypeEnum("recipient_type").notNull(),
    recipientId: text("recipient_id"),
    recipientPhone: text("recipient_phone").notNull(),
    recipientName: text("recipient_name"),
    body: text("body").notNull(),
    status: messageStatusEnum("status").notNull().default("queued"),
    providerMessageId: text("provider_message_id"),
    errorMessage: text("error_message"),
    costEstimate: numeric("cost_estimate", { precision: 8, scale: 4 }),
    sentByUserId: text("sent_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    triggeredBy: text("triggered_by"),
    relatedEntityType: text("related_entity_type"),
    relatedEntityId: text("related_entity_id"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("messages_institution_created_idx").on(
      table.institutionId,
      table.createdAt.desc(),
    ),
    index("messages_branch_created_idx").on(
      table.branchId,
      table.createdAt.desc(),
    ),
    index("messages_status_idx").on(table.status),
  ],
);

export const notificationSettings = pgTable(
  "notification_settings",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    institutionId: text("institution_id")
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    feeReminderEnabled: boolean("fee_reminder_enabled")
      .notNull()
      .default(false),
    feeReminderDaysBefore: integer("fee_reminder_days_before")
      .notNull()
      .default(3),
    feeReminderTemplateId: text("fee_reminder_template_id").references(
      () => messageTemplates.id,
      { onDelete: "set null" },
    ),
    feeReminderChannel: messageSendChannelEnum("fee_reminder_channel")
      .notNull()
      .default("sms"),
    // College-only anti-spam toggle. When true, the cron picks just
    // the *next* due installment per student instead of every overdue
    // one — useful for parents with many overdue installments.
    feeReminderInstallmentsOnly: boolean("fee_reminder_installments_only")
      .notNull()
      .default(false),
    absenceAlertEnabled: boolean("absence_alert_enabled")
      .notNull()
      .default(false),
    absenceAlertTemplateId: text("absence_alert_template_id").references(
      () => messageTemplates.id,
      { onDelete: "set null" },
    ),
    absenceAlertChannel: messageSendChannelEnum("absence_alert_channel")
      .notNull()
      .default("sms"),
    resultPublishedAlertEnabled: boolean("result_published_alert_enabled")
      .notNull()
      .default(false),
    resultPublishedTemplateId: text("result_published_template_id").references(
      () => messageTemplates.id,
      { onDelete: "set null" },
    ),
    resultPublishedChannel: messageSendChannelEnum("result_published_channel")
      .notNull()
      .default("sms"),
    welcomeEnabled: boolean("welcome_enabled").notNull().default(true),
    welcomeTemplateId: text("welcome_template_id").references(
      () => messageTemplates.id,
      { onDelete: "set null" },
    ),
    welcomeChannel: messageSendChannelEnum("welcome_channel")
      .notNull()
      .default("sms"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("notification_settings_institution_uniq").on(
      table.institutionId,
    ),
  ],
);

export type MessageTemplate = typeof messageTemplates.$inferSelect;
export type NewMessageTemplate = typeof messageTemplates.$inferInsert;
export type Message = typeof messages.$inferSelect;
export type NewMessage = typeof messages.$inferInsert;
export type NotificationSettings = typeof notificationSettings.$inferSelect;
export type NewNotificationSettings =
  typeof notificationSettings.$inferInsert;
