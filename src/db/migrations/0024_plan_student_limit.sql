ALTER TABLE "plans" ADD COLUMN "student_limit" integer;--> statement-breakpoint
-- Per-plan student caps. Names changed between spec and seed; mapping:
--   spec "Starter"     → plan "starter"    → 200
--   spec "Growth"      → plan "pro"        → 1000
--   spec "Institution" → plan "enterprise" → NULL (unlimited)
-- Trial gets 200 too so eval accounts don't inherit unlimited by accident.
UPDATE "plans" SET "student_limit" = 200 WHERE "name" ILIKE '%starter%';--> statement-breakpoint
UPDATE "plans" SET "student_limit" = 1000 WHERE "name" ILIKE '%growth%' OR "name" ILIKE '%pro%';--> statement-breakpoint
UPDATE "plans" SET "student_limit" = NULL WHERE "name" ILIKE '%institution%' OR "name" ILIKE '%enterprise%';--> statement-breakpoint
UPDATE "plans" SET "student_limit" = 200 WHERE "name" ILIKE '%trial%';
