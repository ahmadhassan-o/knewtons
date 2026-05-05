CREATE TYPE "public"."fee_category_type" AS ENUM('monthly', 'one_time', 'term', 'annual');--> statement-breakpoint
CREATE TYPE "public"."fee_concession_type" AS ENUM('sibling', 'scholarship', 'staff_child', 'custom');--> statement-breakpoint
CREATE TYPE "public"."fee_discount_type" AS ENUM('percentage', 'fixed_amount');--> statement-breakpoint
CREATE TABLE "fee_categories" (
	"id" text PRIMARY KEY NOT NULL,
	"branch_id" text NOT NULL,
	"name" text NOT NULL,
	"code" text NOT NULL,
	"type" "fee_category_type" NOT NULL,
	"default_amount" numeric(10, 2),
	"is_active" boolean DEFAULT true NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fee_concessions" (
	"id" text PRIMARY KEY NOT NULL,
	"institution_id" text NOT NULL,
	"name" text NOT NULL,
	"type" "fee_concession_type" NOT NULL,
	"discount_type" "fee_discount_type" NOT NULL,
	"discount_value" numeric(10, 2) NOT NULL,
	"applies_to_categories" text[] DEFAULT '{}' NOT NULL,
	"is_auto_apply" boolean DEFAULT false NOT NULL,
	"criteria_json" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fee_structures" (
	"id" text PRIMARY KEY NOT NULL,
	"class_id" text NOT NULL,
	"fee_category_id" text NOT NULL,
	"academic_year_id" text NOT NULL,
	"amount" numeric(10, 2) NOT NULL,
	"due_day_of_month" integer DEFAULT 10 NOT NULL,
	"fine_per_day" numeric(10, 2) DEFAULT '0' NOT NULL,
	"fine_after_days" integer DEFAULT 7 NOT NULL,
	"fine_max_amount" numeric(10, 2),
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "student_concessions" (
	"id" text PRIMARY KEY NOT NULL,
	"student_id" text NOT NULL,
	"concession_id" text NOT NULL,
	"applied_by_user_id" text,
	"applied_at" timestamp with time zone DEFAULT now() NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fee_categories" ADD CONSTRAINT "fee_categories_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_concessions" ADD CONSTRAINT "fee_concessions_institution_id_institutions_id_fk" FOREIGN KEY ("institution_id") REFERENCES "public"."institutions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_structures" ADD CONSTRAINT "fee_structures_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_structures" ADD CONSTRAINT "fee_structures_fee_category_id_fee_categories_id_fk" FOREIGN KEY ("fee_category_id") REFERENCES "public"."fee_categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_structures" ADD CONSTRAINT "fee_structures_academic_year_id_academic_years_id_fk" FOREIGN KEY ("academic_year_id") REFERENCES "public"."academic_years"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_concessions" ADD CONSTRAINT "student_concessions_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_concessions" ADD CONSTRAINT "student_concessions_concession_id_fee_concessions_id_fk" FOREIGN KEY ("concession_id") REFERENCES "public"."fee_concessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_concessions" ADD CONSTRAINT "student_concessions_applied_by_user_id_users_id_fk" FOREIGN KEY ("applied_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "fee_categories_branch_code_uniq" ON "fee_categories" USING btree ("branch_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "fee_structures_class_category_year_uniq" ON "fee_structures" USING btree ("class_id","fee_category_id","academic_year_id");--> statement-breakpoint
CREATE UNIQUE INDEX "student_concessions_student_concession_uniq" ON "student_concessions" USING btree ("student_id","concession_id");