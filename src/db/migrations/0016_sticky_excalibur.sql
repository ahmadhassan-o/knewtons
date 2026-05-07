ALTER TABLE "users" ADD COLUMN "kind" text DEFAULT 'human' NOT NULL;--> statement-breakpoint
ALTER TABLE "branches" ADD COLUMN "login_user_id" text;--> statement-breakpoint
ALTER TABLE "branches" ADD COLUMN "login_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "branches" ADD COLUMN "last_login_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "branches" ADD CONSTRAINT "branches_login_user_id_users_id_fk" FOREIGN KEY ("login_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;