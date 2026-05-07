CREATE TYPE "public"."message_category" AS ENUM('fee_reminder', 'attendance_alert', 'exam_result', 'welcome', 'general', 'custom');--> statement-breakpoint
CREATE TYPE "public"."message_channel" AS ENUM('sms', 'whatsapp', 'multi');--> statement-breakpoint
CREATE TYPE "public"."message_recipient_type" AS ENUM('guardian', 'staff', 'custom');--> statement-breakpoint
CREATE TYPE "public"."message_send_channel" AS ENUM('sms', 'whatsapp');--> statement-breakpoint
CREATE TYPE "public"."message_status" AS ENUM('queued', 'sent', 'delivered', 'failed', 'console_logged');--> statement-breakpoint
CREATE TABLE "message_templates" (
	"id" text PRIMARY KEY NOT NULL,
	"institution_id" text NOT NULL,
	"branch_id" text,
	"name" text NOT NULL,
	"category" "message_category" NOT NULL,
	"channel" "message_channel" NOT NULL,
	"body_template" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"is_system" boolean DEFAULT false NOT NULL,
	"created_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "messages" (
	"id" text PRIMARY KEY NOT NULL,
	"institution_id" text NOT NULL,
	"branch_id" text,
	"template_id" text,
	"channel" "message_send_channel" NOT NULL,
	"recipient_type" "message_recipient_type" NOT NULL,
	"recipient_id" text,
	"recipient_phone" text NOT NULL,
	"recipient_name" text,
	"body" text NOT NULL,
	"status" "message_status" DEFAULT 'queued' NOT NULL,
	"provider_message_id" text,
	"error_message" text,
	"cost_estimate" numeric(8, 4),
	"sent_by_user_id" text,
	"triggered_by" text,
	"related_entity_type" text,
	"related_entity_id" text,
	"sent_at" timestamp with time zone,
	"delivered_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notification_settings" (
	"id" text PRIMARY KEY NOT NULL,
	"institution_id" text NOT NULL,
	"fee_reminder_enabled" boolean DEFAULT false NOT NULL,
	"fee_reminder_days_before" integer DEFAULT 3 NOT NULL,
	"fee_reminder_template_id" text,
	"fee_reminder_channel" "message_send_channel" DEFAULT 'sms' NOT NULL,
	"absence_alert_enabled" boolean DEFAULT false NOT NULL,
	"absence_alert_template_id" text,
	"absence_alert_channel" "message_send_channel" DEFAULT 'sms' NOT NULL,
	"result_published_alert_enabled" boolean DEFAULT false NOT NULL,
	"result_published_template_id" text,
	"result_published_channel" "message_send_channel" DEFAULT 'sms' NOT NULL,
	"welcome_enabled" boolean DEFAULT true NOT NULL,
	"welcome_template_id" text,
	"welcome_channel" "message_send_channel" DEFAULT 'sms' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "message_templates" ADD CONSTRAINT "message_templates_institution_id_institutions_id_fk" FOREIGN KEY ("institution_id") REFERENCES "public"."institutions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message_templates" ADD CONSTRAINT "message_templates_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message_templates" ADD CONSTRAINT "message_templates_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_institution_id_institutions_id_fk" FOREIGN KEY ("institution_id") REFERENCES "public"."institutions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_template_id_message_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."message_templates"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_sent_by_user_id_users_id_fk" FOREIGN KEY ("sent_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_settings" ADD CONSTRAINT "notification_settings_institution_id_institutions_id_fk" FOREIGN KEY ("institution_id") REFERENCES "public"."institutions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_settings" ADD CONSTRAINT "notification_settings_fee_reminder_template_id_message_templates_id_fk" FOREIGN KEY ("fee_reminder_template_id") REFERENCES "public"."message_templates"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_settings" ADD CONSTRAINT "notification_settings_absence_alert_template_id_message_templates_id_fk" FOREIGN KEY ("absence_alert_template_id") REFERENCES "public"."message_templates"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_settings" ADD CONSTRAINT "notification_settings_result_published_template_id_message_templates_id_fk" FOREIGN KEY ("result_published_template_id") REFERENCES "public"."message_templates"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_settings" ADD CONSTRAINT "notification_settings_welcome_template_id_message_templates_id_fk" FOREIGN KEY ("welcome_template_id") REFERENCES "public"."message_templates"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "message_templates_institution_name_uniq" ON "message_templates" USING btree ("institution_id","name");--> statement-breakpoint
CREATE INDEX "messages_institution_created_idx" ON "messages" USING btree ("institution_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "messages_branch_created_idx" ON "messages" USING btree ("branch_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "messages_status_idx" ON "messages" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "notification_settings_institution_uniq" ON "notification_settings" USING btree ("institution_id");