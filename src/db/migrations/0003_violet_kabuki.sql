CREATE TYPE "public"."institution_type" AS ENUM('school', 'college', 'school_and_college');--> statement-breakpoint
CREATE TYPE "public"."exam_model" AS ENUM('annual', 'term_with_final', 'term_weighted', 'semester', 'continuous');--> statement-breakpoint
CREATE TYPE "public"."grading_scale_type" AS ENUM('letter', 'gpa', 'descriptive');--> statement-breakpoint
CREATE TABLE "academic_years" (
	"id" text PRIMARY KEY NOT NULL,
	"institution_id" text NOT NULL,
	"name" text NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"exam_model" "exam_model" NOT NULL,
	"default_grading_scale_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "grade_bands" (
	"id" text PRIMARY KEY NOT NULL,
	"grading_scale_id" text NOT NULL,
	"grade" text NOT NULL,
	"gp" numeric(4, 2),
	"min_pct" numeric(5, 2) NOT NULL,
	"max_pct" numeric(5, 2) NOT NULL,
	"is_pass" boolean DEFAULT true NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "grading_scales" (
	"id" text PRIMARY KEY NOT NULL,
	"institution_id" text,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"scale_type" "grading_scale_type" NOT NULL,
	"is_system" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "institutions" ADD COLUMN "onboarding_completed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "institutions" ADD COLUMN "onboarding_step" text DEFAULT 'welcome' NOT NULL;--> statement-breakpoint
ALTER TABLE "institutions" ADD COLUMN "institution_type" "institution_type";--> statement-breakpoint
ALTER TABLE "institutions" ADD COLUMN "country" text DEFAULT 'PK' NOT NULL;--> statement-breakpoint
ALTER TABLE "institutions" ADD COLUMN "city" text;--> statement-breakpoint
ALTER TABLE "institutions" ADD COLUMN "contact_email" text;--> statement-breakpoint
ALTER TABLE "institutions" ADD COLUMN "contact_phone" text;--> statement-breakpoint
ALTER TABLE "academic_years" ADD CONSTRAINT "academic_years_institution_id_institutions_id_fk" FOREIGN KEY ("institution_id") REFERENCES "public"."institutions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "academic_years" ADD CONSTRAINT "academic_years_default_grading_scale_id_grading_scales_id_fk" FOREIGN KEY ("default_grading_scale_id") REFERENCES "public"."grading_scales"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grade_bands" ADD CONSTRAINT "grade_bands_grading_scale_id_grading_scales_id_fk" FOREIGN KEY ("grading_scale_id") REFERENCES "public"."grading_scales"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grading_scales" ADD CONSTRAINT "grading_scales_institution_id_institutions_id_fk" FOREIGN KEY ("institution_id") REFERENCES "public"."institutions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "grade_bands_scale_grade_uniq" ON "grade_bands" USING btree ("grading_scale_id","grade");--> statement-breakpoint
CREATE UNIQUE INDEX "grading_scales_inst_code_uniq" ON "grading_scales" USING btree ("institution_id","code");