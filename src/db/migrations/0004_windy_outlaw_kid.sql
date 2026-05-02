-- Idempotent: a previous run of this migration was applied to the DB before
-- the schema files / drizzle journal were git-restored, so the columns and
-- FKs already exist. The IF NOT EXISTS clauses + DO blocks let drizzle
-- re-record the migration in __drizzle_migrations without erroring on the
-- duplicate ADD COLUMN / ADD CONSTRAINT statements.
ALTER TABLE "institutions" ADD COLUMN IF NOT EXISTS "logo_url" text;--> statement-breakpoint
ALTER TABLE "institutions" ADD COLUMN IF NOT EXISTS "primary_color_override" text;--> statement-breakpoint
ALTER TABLE "branches" ADD COLUMN IF NOT EXISTS "email" text;--> statement-breakpoint
ALTER TABLE "branches" ADD COLUMN IF NOT EXISTS "is_active" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "branches" ADD COLUMN IF NOT EXISTS "head_user_id" text;--> statement-breakpoint
ALTER TABLE "memberships" ADD COLUMN IF NOT EXISTS "invited_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "memberships" ADD COLUMN IF NOT EXISTS "invited_by_user_id" text;--> statement-breakpoint
ALTER TABLE "memberships" ADD COLUMN IF NOT EXISTS "accepted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "memberships" ADD COLUMN IF NOT EXISTS "temp_password_used" boolean DEFAULT false NOT NULL;--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'branches_head_user_id_users_id_fk') THEN
    ALTER TABLE "branches" ADD CONSTRAINT "branches_head_user_id_users_id_fk" FOREIGN KEY ("head_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  END IF;
END $$;--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'memberships_invited_by_user_id_users_id_fk') THEN
    ALTER TABLE "memberships" ADD CONSTRAINT "memberships_invited_by_user_id_users_id_fk" FOREIGN KEY ("invited_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  END IF;
END $$;
