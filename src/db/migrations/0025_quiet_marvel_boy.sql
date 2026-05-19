CREATE TYPE "public"."expense_payment_method" AS ENUM('cash', 'bank_transfer', 'cheque', 'other');--> statement-breakpoint
CREATE TYPE "public"."expense_status" AS ENUM('recorded', 'pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."salary_component_kind" AS ENUM('allowance', 'deduction');--> statement-breakpoint
CREATE TYPE "public"."salary_payment_status" AS ENUM('unpaid', 'paid');--> statement-breakpoint
CREATE TYPE "public"."staff_advance_status" AS ENUM('active', 'cleared', 'cancelled');--> statement-breakpoint
CREATE TABLE "expense_categories" (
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
CREATE TABLE "expenses" (
	"id" text PRIMARY KEY NOT NULL,
	"branch_id" text NOT NULL,
	"category_id" text NOT NULL,
	"amount" numeric(10, 2) NOT NULL,
	"expense_date" date NOT NULL,
	"vendor" text,
	"description" text,
	"payment_method" "expense_payment_method" DEFAULT 'cash' NOT NULL,
	"reference_no" text,
	"status" "expense_status" DEFAULT 'recorded' NOT NULL,
	"approved_by_user_id" text,
	"approved_at" timestamp with time zone,
	"rejection_reason" text,
	"created_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"deleted_by_user_id" text,
	"delete_reason" text
);
--> statement-breakpoint
CREATE TABLE "salary_payments" (
	"id" text PRIMARY KEY NOT NULL,
	"staff_id" text NOT NULL,
	"branch_id" text NOT NULL,
	"pay_month" text NOT NULL,
	"basic_salary" numeric(10, 2) NOT NULL,
	"allowances_total" numeric(10, 2) DEFAULT '0' NOT NULL,
	"deductions_total" numeric(10, 2) DEFAULT '0' NOT NULL,
	"advance_deduction" numeric(10, 2) DEFAULT '0' NOT NULL,
	"attendance_deduction" numeric(10, 2) DEFAULT '0' NOT NULL,
	"net_pay" numeric(10, 2) NOT NULL,
	"status" "salary_payment_status" DEFAULT 'unpaid' NOT NULL,
	"paid_at" timestamp with time zone,
	"paid_method" text,
	"notes" text,
	"components_snapshot" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "staff_advances" (
	"id" text PRIMARY KEY NOT NULL,
	"staff_id" text NOT NULL,
	"branch_id" text NOT NULL,
	"total_amount" numeric(10, 2) NOT NULL,
	"monthly_deduction" numeric(10, 2) NOT NULL,
	"remaining_amount" numeric(10, 2) NOT NULL,
	"reason" text,
	"status" "staff_advance_status" DEFAULT 'active' NOT NULL,
	"started_month" text NOT NULL,
	"created_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"deleted_by_user_id" text,
	"delete_reason" text
);
--> statement-breakpoint
CREATE TABLE "staff_salary_components" (
	"id" text PRIMARY KEY NOT NULL,
	"salary_structure_id" text NOT NULL,
	"kind" "salary_component_kind" NOT NULL,
	"label" text NOT NULL,
	"amount" numeric(10, 2) NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "staff_salary_structures" (
	"id" text PRIMARY KEY NOT NULL,
	"staff_id" text NOT NULL,
	"branch_id" text NOT NULL,
	"basic_salary" numeric(10, 2) NOT NULL,
	"attendance_linked" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"effective_from" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"deleted_by_user_id" text,
	"delete_reason" text
);
--> statement-breakpoint
ALTER TABLE "institutions" ADD COLUMN "expenses_approval_required" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "expense_categories" ADD CONSTRAINT "expense_categories_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_category_id_expense_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."expense_categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_approved_by_user_id_users_id_fk" FOREIGN KEY ("approved_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_deleted_by_user_id_users_id_fk" FOREIGN KEY ("deleted_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "salary_payments" ADD CONSTRAINT "salary_payments_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "salary_payments" ADD CONSTRAINT "salary_payments_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "salary_payments" ADD CONSTRAINT "salary_payments_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_advances" ADD CONSTRAINT "staff_advances_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_advances" ADD CONSTRAINT "staff_advances_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_advances" ADD CONSTRAINT "staff_advances_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_advances" ADD CONSTRAINT "staff_advances_deleted_by_user_id_users_id_fk" FOREIGN KEY ("deleted_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_salary_components" ADD CONSTRAINT "staff_salary_components_salary_structure_id_staff_salary_structures_id_fk" FOREIGN KEY ("salary_structure_id") REFERENCES "public"."staff_salary_structures"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_salary_structures" ADD CONSTRAINT "staff_salary_structures_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_salary_structures" ADD CONSTRAINT "staff_salary_structures_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_salary_structures" ADD CONSTRAINT "staff_salary_structures_deleted_by_user_id_users_id_fk" FOREIGN KEY ("deleted_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "expense_categories_branch_idx" ON "expense_categories" USING btree ("branch_id","display_order") WHERE deleted_at is null;--> statement-breakpoint
CREATE INDEX "expenses_branch_date_idx" ON "expenses" USING btree ("branch_id","expense_date" DESC NULLS LAST) WHERE deleted_at is null;--> statement-breakpoint
CREATE INDEX "expenses_branch_status_idx" ON "expenses" USING btree ("branch_id","status") WHERE deleted_at is null;--> statement-breakpoint
CREATE UNIQUE INDEX "salary_payments_staff_month_uniq" ON "salary_payments" USING btree ("staff_id","pay_month");--> statement-breakpoint
CREATE INDEX "salary_payments_branch_month_idx" ON "salary_payments" USING btree ("branch_id","pay_month");--> statement-breakpoint
CREATE INDEX "staff_advances_branch_status_idx" ON "staff_advances" USING btree ("branch_id","status") WHERE deleted_at is null;--> statement-breakpoint
CREATE INDEX "staff_advances_staff_idx" ON "staff_advances" USING btree ("staff_id") WHERE deleted_at is null;--> statement-breakpoint
CREATE UNIQUE INDEX "staff_salary_structures_staff_uniq" ON "staff_salary_structures" USING btree ("staff_id") WHERE deleted_at is null;--> statement-breakpoint
CREATE INDEX "staff_salary_structures_branch_idx" ON "staff_salary_structures" USING btree ("branch_id") WHERE deleted_at is null;