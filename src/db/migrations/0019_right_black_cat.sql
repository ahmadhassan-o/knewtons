ALTER TABLE "staff" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "staff" ADD COLUMN "deleted_by_user_id" text;--> statement-breakpoint
ALTER TABLE "staff" ADD COLUMN "delete_reason" text;--> statement-breakpoint
ALTER TABLE "students" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "students" ADD COLUMN "deleted_by_user_id" text;--> statement-breakpoint
ALTER TABLE "students" ADD COLUMN "delete_reason" text;--> statement-breakpoint
ALTER TABLE "staff" ADD CONSTRAINT "staff_deleted_by_user_id_users_id_fk" FOREIGN KEY ("deleted_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "students" ADD CONSTRAINT "students_deleted_by_user_id_users_id_fk" FOREIGN KEY ("deleted_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "staff_deleted_at_idx" ON "staff" USING btree ("deleted_at") WHERE deleted_at is null;--> statement-breakpoint
CREATE INDEX "students_deleted_at_idx" ON "students" USING btree ("deleted_at") WHERE deleted_at is null;