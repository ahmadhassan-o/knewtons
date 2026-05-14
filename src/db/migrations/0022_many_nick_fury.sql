CREATE TABLE "class_test_results" (
	"id" text PRIMARY KEY NOT NULL,
	"class_test_id" text NOT NULL,
	"class_test_subject_id" text NOT NULL,
	"student_id" text NOT NULL,
	"marks_obtained" numeric(6, 2),
	"is_absent" boolean DEFAULT false NOT NULL,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "class_test_subjects" (
	"id" text PRIMARY KEY NOT NULL,
	"class_test_id" text NOT NULL,
	"subject_id" text,
	"subject_name" text NOT NULL,
	"max_marks" integer NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "class_tests" (
	"id" text PRIMARY KEY NOT NULL,
	"branch_id" text NOT NULL,
	"class_id" text NOT NULL,
	"section_id" text,
	"name" text NOT NULL,
	"test_date" date NOT NULL,
	"total_marks" integer DEFAULT 0 NOT NULL,
	"notify_parents" boolean DEFAULT false NOT NULL,
	"notes" text,
	"created_by_user_id" text,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "class_test_results" ADD CONSTRAINT "class_test_results_class_test_id_class_tests_id_fk" FOREIGN KEY ("class_test_id") REFERENCES "public"."class_tests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_test_results" ADD CONSTRAINT "class_test_results_class_test_subject_id_class_test_subjects_id_fk" FOREIGN KEY ("class_test_subject_id") REFERENCES "public"."class_test_subjects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_test_results" ADD CONSTRAINT "class_test_results_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_test_subjects" ADD CONSTRAINT "class_test_subjects_class_test_id_class_tests_id_fk" FOREIGN KEY ("class_test_id") REFERENCES "public"."class_tests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_test_subjects" ADD CONSTRAINT "class_test_subjects_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_tests" ADD CONSTRAINT "class_tests_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_tests" ADD CONSTRAINT "class_tests_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_tests" ADD CONSTRAINT "class_tests_section_id_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."sections"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_tests" ADD CONSTRAINT "class_tests_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "class_test_results_subject_student_uniq" ON "class_test_results" USING btree ("class_test_subject_id","student_id");--> statement-breakpoint
CREATE INDEX "class_test_results_test_idx" ON "class_test_results" USING btree ("class_test_id");--> statement-breakpoint
CREATE INDEX "class_test_results_student_idx" ON "class_test_results" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "class_test_subjects_test_idx" ON "class_test_subjects" USING btree ("class_test_id");--> statement-breakpoint
CREATE INDEX "class_tests_branch_class_idx" ON "class_tests" USING btree ("branch_id","class_id");--> statement-breakpoint
CREATE INDEX "class_tests_deleted_at_idx" ON "class_tests" USING btree ("deleted_at") WHERE deleted_at is null;