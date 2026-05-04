CREATE TYPE "public"."admission_status" AS ENUM('enrolled', 'withdrawn', 'transferred_out', 'inactive', 'passed_out');--> statement-breakpoint
CREATE TYPE "public"."document_category" AS ENUM('identification', 'academic', 'medical', 'legal', 'other');--> statement-breakpoint
CREATE TYPE "public"."document_entity_type" AS ENUM('student', 'staff', 'guardian', 'inquiry');--> statement-breakpoint
CREATE TYPE "public"."employment_status" AS ENUM('active', 'on_leave', 'resigned', 'terminated');--> statement-breakpoint
CREATE TYPE "public"."person_gender" AS ENUM('male', 'female', 'other');--> statement-breakpoint
CREATE TYPE "public"."guardian_relationship" AS ENUM('father', 'mother', 'brother', 'sister', 'uncle', 'aunt', 'grandfather', 'grandmother', 'guardian', 'other');--> statement-breakpoint
CREATE TYPE "public"."inquiry_source" AS ENUM('walk_in', 'phone', 'referral', 'website', 'social_media', 'other');--> statement-breakpoint
CREATE TYPE "public"."inquiry_status" AS ENUM('new', 'contacted', 'test_scheduled', 'tested', 'admitted', 'rejected', 'withdrew');--> statement-breakpoint
CREATE TYPE "public"."year_end_admission_status" AS ENUM('enrolled', 'promoted', 'failed', 'withdrawn', 'transferred');--> statement-breakpoint
CREATE TABLE "admission_inquiries" (
	"id" text PRIMARY KEY NOT NULL,
	"branch_id" text NOT NULL,
	"student_first_name" text NOT NULL,
	"student_last_name" text NOT NULL,
	"student_date_of_birth" date,
	"intended_class_id" text,
	"parent_name" text NOT NULL,
	"parent_phone" text NOT NULL,
	"parent_email" text,
	"parent_cnic" text,
	"address" text,
	"previous_school" text,
	"inquiry_source" "inquiry_source" DEFAULT 'walk_in' NOT NULL,
	"referred_by" text,
	"notes" text,
	"status" "inquiry_status" DEFAULT 'new' NOT NULL,
	"next_followup_date" date,
	"assigned_to_user_id" text,
	"converted_to_student_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "documents" (
	"id" text PRIMARY KEY NOT NULL,
	"entity_type" "document_entity_type" NOT NULL,
	"entity_id" text NOT NULL,
	"name" text NOT NULL,
	"category" "document_category" DEFAULT 'other' NOT NULL,
	"file_url" text NOT NULL,
	"mime_type" text NOT NULL,
	"file_size_bytes" integer NOT NULL,
	"uploaded_by_user_id" text,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "guardians" (
	"id" text PRIMARY KEY NOT NULL,
	"institution_id" text NOT NULL,
	"cnic" text,
	"first_name" text NOT NULL,
	"last_name" text NOT NULL,
	"relationship" "guardian_relationship" NOT NULL,
	"occupation" text,
	"phone_primary" text NOT NULL,
	"phone_secondary" text,
	"email" text,
	"address" text,
	"is_primary_contact" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "staff" (
	"id" text PRIMARY KEY NOT NULL,
	"institution_id" text NOT NULL,
	"branch_id" text,
	"user_id" text,
	"staff_id_number" text NOT NULL,
	"cnic" text,
	"first_name" text NOT NULL,
	"last_name" text NOT NULL,
	"date_of_birth" date,
	"gender" "person_gender",
	"phone_primary" text NOT NULL,
	"phone_secondary" text,
	"email" text,
	"address" text,
	"photo_url" text,
	"designation" text NOT NULL,
	"department" text,
	"is_teaching" boolean DEFAULT true NOT NULL,
	"qualifications" text,
	"joining_date" date NOT NULL,
	"employment_status" "employment_status" DEFAULT 'active' NOT NULL,
	"salary" numeric(10, 2),
	"bank_account" text,
	"emergency_contact" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "student_classes" (
	"id" text PRIMARY KEY NOT NULL,
	"student_id" text NOT NULL,
	"academic_year_id" text NOT NULL,
	"class_id" text NOT NULL,
	"section_id" text NOT NULL,
	"roll_number" integer,
	"admission_status_at_year" "year_end_admission_status" DEFAULT 'enrolled' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "student_guardians" (
	"id" text PRIMARY KEY NOT NULL,
	"student_id" text NOT NULL,
	"guardian_id" text NOT NULL,
	"relationship_to_student" text NOT NULL,
	"can_pickup" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "students" (
	"id" text PRIMARY KEY NOT NULL,
	"branch_id" text NOT NULL,
	"gr_number" text NOT NULL,
	"b_form" text,
	"first_name" text NOT NULL,
	"last_name" text NOT NULL,
	"date_of_birth" date NOT NULL,
	"gender" "person_gender" NOT NULL,
	"religion" text,
	"blood_group" text,
	"nationality" text DEFAULT 'Pakistani' NOT NULL,
	"photo_url" text,
	"address" text,
	"current_class_id" text,
	"current_section_id" text,
	"roll_number" integer,
	"admission_date" date,
	"admission_status" "admission_status" DEFAULT 'enrolled' NOT NULL,
	"withdrawal_date" date,
	"withdrawal_reason" text,
	"previous_school" text,
	"medical_notes" text,
	"emergency_contact" text,
	"pickup_authorized" text[],
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "admission_inquiries" ADD CONSTRAINT "admission_inquiries_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admission_inquiries" ADD CONSTRAINT "admission_inquiries_intended_class_id_classes_id_fk" FOREIGN KEY ("intended_class_id") REFERENCES "public"."classes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admission_inquiries" ADD CONSTRAINT "admission_inquiries_assigned_to_user_id_users_id_fk" FOREIGN KEY ("assigned_to_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admission_inquiries" ADD CONSTRAINT "admission_inquiries_converted_to_student_id_students_id_fk" FOREIGN KEY ("converted_to_student_id") REFERENCES "public"."students"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_uploaded_by_user_id_users_id_fk" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guardians" ADD CONSTRAINT "guardians_institution_id_institutions_id_fk" FOREIGN KEY ("institution_id") REFERENCES "public"."institutions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff" ADD CONSTRAINT "staff_institution_id_institutions_id_fk" FOREIGN KEY ("institution_id") REFERENCES "public"."institutions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff" ADD CONSTRAINT "staff_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff" ADD CONSTRAINT "staff_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_classes" ADD CONSTRAINT "student_classes_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_classes" ADD CONSTRAINT "student_classes_academic_year_id_academic_years_id_fk" FOREIGN KEY ("academic_year_id") REFERENCES "public"."academic_years"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_classes" ADD CONSTRAINT "student_classes_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_classes" ADD CONSTRAINT "student_classes_section_id_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."sections"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_guardians" ADD CONSTRAINT "student_guardians_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_guardians" ADD CONSTRAINT "student_guardians_guardian_id_guardians_id_fk" FOREIGN KEY ("guardian_id") REFERENCES "public"."guardians"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "students" ADD CONSTRAINT "students_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "students" ADD CONSTRAINT "students_current_class_id_classes_id_fk" FOREIGN KEY ("current_class_id") REFERENCES "public"."classes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "students" ADD CONSTRAINT "students_current_section_id_sections_id_fk" FOREIGN KEY ("current_section_id") REFERENCES "public"."sections"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "student_classes_student_year_uniq" ON "student_classes" USING btree ("student_id","academic_year_id");--> statement-breakpoint
CREATE UNIQUE INDEX "student_guardians_student_guardian_uniq" ON "student_guardians" USING btree ("student_id","guardian_id");--> statement-breakpoint
CREATE UNIQUE INDEX "students_branch_section_roll_uniq" ON "students" USING btree ("branch_id","current_section_id","roll_number");