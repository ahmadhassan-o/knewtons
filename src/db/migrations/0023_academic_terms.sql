CREATE TABLE "academic_terms" (
	"id" text PRIMARY KEY NOT NULL,
	"branch_id" text NOT NULL,
	"name" text NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "exam_test_rollup_marks" (
	"id" text PRIMARY KEY NOT NULL,
	"exam_id" text NOT NULL,
	"student_id" text NOT NULL,
	"subject_id" text,
	"subject_name" text NOT NULL,
	"test_total_marks" numeric(8, 2) DEFAULT '0' NOT NULL,
	"test_obtained_marks" numeric(8, 2) DEFAULT '0' NOT NULL,
	"is_manual_override" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "branches" ADD COLUMN "tests_rollup_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "branches" ADD COLUMN "tests_weight_percent" integer DEFAULT 20 NOT NULL;--> statement-breakpoint
ALTER TABLE "exams" ADD COLUMN "academic_term_id" text;--> statement-breakpoint
ALTER TABLE "class_tests" ADD COLUMN "academic_term_id" text;--> statement-breakpoint
ALTER TABLE "academic_terms" ADD CONSTRAINT "academic_terms_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_test_rollup_marks" ADD CONSTRAINT "exam_test_rollup_marks_exam_id_exams_id_fk" FOREIGN KEY ("exam_id") REFERENCES "public"."exams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_test_rollup_marks" ADD CONSTRAINT "exam_test_rollup_marks_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_test_rollup_marks" ADD CONSTRAINT "exam_test_rollup_marks_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "academic_terms_branch_order_idx" ON "academic_terms" USING btree ("branch_id","display_order") WHERE deleted_at is null;--> statement-breakpoint
CREATE UNIQUE INDEX "exam_test_rollup_exam_student_subject_uniq" ON "exam_test_rollup_marks" USING btree ("exam_id","student_id","subject_name");--> statement-breakpoint
ALTER TABLE "exams" ADD CONSTRAINT "exams_academic_term_id_academic_terms_id_fk" FOREIGN KEY ("academic_term_id") REFERENCES "public"."academic_terms"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_tests" ADD CONSTRAINT "class_tests_academic_term_id_academic_terms_id_fk" FOREIGN KEY ("academic_term_id") REFERENCES "public"."academic_terms"("id") ON DELETE set null ON UPDATE no action;