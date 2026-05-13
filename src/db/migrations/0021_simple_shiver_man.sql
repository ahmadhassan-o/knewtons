ALTER TABLE "branches" ADD COLUMN "head_name" text;--> statement-breakpoint
ALTER TABLE "branches" ADD COLUMN "working_days" jsonb DEFAULT '["mon","tue","wed","thu","fri","sat"]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "branches" ADD COLUMN "saturday_half_day" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "branches" ADD COLUMN "school_start_time" time;--> statement-breakpoint
ALTER TABLE "branches" ADD COLUMN "school_end_time" time;--> statement-breakpoint
ALTER TABLE "branches" ADD COLUMN "lunch_time" time;