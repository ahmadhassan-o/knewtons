ALTER TABLE "sessions" ADD COLUMN "impersonated_institution_id" text;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "impersonation_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "institutions" DROP COLUMN "plan";--> statement-breakpoint
DROP TYPE "public"."institution_plan";