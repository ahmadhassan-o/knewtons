CREATE TYPE "public"."branch_type" AS ENUM('school', 'college');--> statement-breakpoint
CREATE TYPE "public"."fee_installment_status" AS ENUM('unpaid', 'paid', 'overdue', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."voucher_plan_type" AS ENUM('full', 'monthly', 'quarterly', 'custom');--> statement-breakpoint
CREATE TABLE "fee_installments" (
	"id" text PRIMARY KEY NOT NULL,
	"voucher_id" text NOT NULL,
	"installment_no" integer NOT NULL,
	"amount" numeric(10, 2) NOT NULL,
	"due_date" date NOT NULL,
	"status" "fee_installment_status" DEFAULT 'unpaid' NOT NULL,
	"paid_at" timestamp with time zone,
	"paid_amount" numeric(10, 2) DEFAULT '0' NOT NULL,
	"receipt_no" text,
	"kuickpay_psid" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "branches" ADD COLUMN "type" "branch_type" DEFAULT 'school' NOT NULL;--> statement-breakpoint
ALTER TABLE "vouchers" ADD COLUMN "plan_type" "voucher_plan_type" DEFAULT 'full' NOT NULL;--> statement-breakpoint
ALTER TABLE "vouchers" ADD COLUMN "total_installments" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "fee_installments" ADD CONSTRAINT "fee_installments_voucher_id_vouchers_id_fk" FOREIGN KEY ("voucher_id") REFERENCES "public"."vouchers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "fee_installments_voucher_no_uniq" ON "fee_installments" USING btree ("voucher_id","installment_no");--> statement-breakpoint
CREATE INDEX "fee_installments_voucher_idx" ON "fee_installments" USING btree ("voucher_id");--> statement-breakpoint
CREATE INDEX "fee_installments_due_date_status_idx" ON "fee_installments" USING btree ("due_date","status") WHERE status in ('unpaid', 'overdue');