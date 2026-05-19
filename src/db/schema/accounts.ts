// Phase K — Accounts module. Tables for expense tracking + structured
// staff salary (basic + named allowances/deductions), staff advances
// ("peshgi") that auto-deduct over time, and per-month payslip records
// with an immutable components_snapshot so historic payslips don't shift
// when the structure later changes.
//
// Scope is the realistic 90% for Pakistani small/mid private schools —
// NOT statutory payroll (no EOBI / income tax slabs / PF engine). Schools
// needing those use dedicated accounting software.
//
// Money convention: numeric(10,2) — same as vouchers / payments / staff
// salary. Soft delete: deletedAt + the heavier audit trio on money tables
// (deletedByUserId + deleteReason); the lighter pattern for the lookup
// tables (expense_categories) where a missing actor is acceptable.
//
// IMPORTANT: staff attendance does not exist in this app (the attendance
// module is student-only). The `attendance_linked` flag on a salary
// structure stays as forward-looking infrastructure; the salary generator
// always sets `attendance_deduction = 0` until a staff attendance source
// lands. The UI surfaces this clearly when the toggle is enabled.
import {
  pgTable,
  text,
  timestamp,
  boolean,
  integer,
  pgEnum,
  numeric,
  date,
  jsonb,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { createId } from "@paralleldrive/cuid2";
import { branches } from "./branches";
import { staff } from "./people";
import { users } from "./auth";

export const expensePaymentMethodEnum = pgEnum("expense_payment_method", [
  "cash",
  "bank_transfer",
  "cheque",
  "other",
]);

export const expenseStatusEnum = pgEnum("expense_status", [
  "recorded",
  "pending",
  "approved",
  "rejected",
]);

export const salaryComponentKindEnum = pgEnum("salary_component_kind", [
  "allowance",
  "deduction",
]);

export const staffAdvanceStatusEnum = pgEnum("staff_advance_status", [
  "active",
  "cleared",
  "cancelled",
]);

export const salaryPaymentStatusEnum = pgEnum("salary_payment_status", [
  "unpaid",
  "paid",
]);

// Per-branch list of expense buckets. Seeded on branch create from
// DEFAULT_EXPENSE_CATEGORIES (see branch.ts) and manageable via the
// /accounts settings UI. Light soft-delete (deletedAt only) matches the
// academic_terms pattern.
export const expenseCategories = pgTable(
  "expense_categories",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    branchId: text("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    displayOrder: integer("display_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("expense_categories_branch_idx")
      .on(table.branchId, table.displayOrder)
      .where(sql`deleted_at is null`),
  ],
);

// One recorded expense. FK to category is RESTRICT so a category can't
// be hard-deleted while still referenced; the UI soft-deletes (isActive)
// instead. Status: 'recorded' if the institution has approval disabled,
// 'pending' if enabled — owner then approves/rejects.
export const expenses = pgTable(
  "expenses",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    branchId: text("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    categoryId: text("category_id")
      .notNull()
      .references(() => expenseCategories.id, { onDelete: "restrict" }),
    amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
    expenseDate: date("expense_date").notNull(),
    vendor: text("vendor"),
    description: text("description"),
    paymentMethod: expensePaymentMethodEnum("payment_method")
      .notNull()
      .default("cash"),
    referenceNo: text("reference_no"),
    status: expenseStatusEnum("status").notNull().default("recorded"),
    approvedByUserId: text("approved_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    rejectionReason: text("rejection_reason"),
    createdByUserId: text("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedByUserId: text("deleted_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    deleteReason: text("delete_reason"),
  },
  (table) => [
    index("expenses_branch_date_idx")
      .on(table.branchId, table.expenseDate.desc())
      .where(sql`deleted_at is null`),
    index("expenses_branch_status_idx")
      .on(table.branchId, table.status)
      .where(sql`deleted_at is null`),
  ],
);

// One active salary structure per staff member. structureUpsert replaces
// the row in place (and replaces its child components in the same tx),
// so historic payslips depend on components_snapshot rather than this
// table. Unique partial index keeps the one-per-staff invariant.
export const staffSalaryStructures = pgTable(
  "staff_salary_structures",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    staffId: text("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    branchId: text("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    basicSalary: numeric("basic_salary", { precision: 10, scale: 2 }).notNull(),
    // Forward-looking. Staff attendance doesn't exist yet; when true, the
    // salary generator still emits attendance_deduction=0 and the UI
    // surfaces a "no staff attendance source — adjust manually" note.
    attendanceLinked: boolean("attendance_linked").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    effectiveFrom: date("effective_from").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedByUserId: text("deleted_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    deleteReason: text("delete_reason"),
  },
  (table) => [
    uniqueIndex("staff_salary_structures_staff_uniq")
      .on(table.staffId)
      .where(sql`deleted_at is null`),
    index("staff_salary_structures_branch_idx")
      .on(table.branchId)
      .where(sql`deleted_at is null`),
  ],
);

// Named allowance / deduction rows. Cascade-deleted with the parent
// structure since they have no independent identity.
export const staffSalaryComponents = pgTable("staff_salary_components", {
  id: text("id").primaryKey().$defaultFn(() => createId()),
  salaryStructureId: text("salary_structure_id")
    .notNull()
    .references(() => staffSalaryStructures.id, { onDelete: "cascade" }),
  kind: salaryComponentKindEnum("kind").notNull(),
  label: text("label").notNull(),
  amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
  displayOrder: integer("display_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// Peshgi. The advance auto-deducts up to monthly_deduction in each
// generated payslip until remaining_amount hits 0, at which point the
// row flips to 'cleared'. 'cancelled' is a manual stop without further
// deductions.
export const staffAdvances = pgTable(
  "staff_advances",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    staffId: text("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    branchId: text("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    totalAmount: numeric("total_amount", { precision: 10, scale: 2 }).notNull(),
    monthlyDeduction: numeric("monthly_deduction", {
      precision: 10,
      scale: 2,
    }).notNull(),
    remainingAmount: numeric("remaining_amount", {
      precision: 10,
      scale: 2,
    }).notNull(),
    reason: text("reason"),
    status: staffAdvanceStatusEnum("status").notNull().default("active"),
    startedMonth: text("started_month").notNull(),
    createdByUserId: text("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedByUserId: text("deleted_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    deleteReason: text("delete_reason"),
  },
  (table) => [
    index("staff_advances_branch_status_idx")
      .on(table.branchId, table.status)
      .where(sql`deleted_at is null`),
    index("staff_advances_staff_idx")
      .on(table.staffId)
      .where(sql`deleted_at is null`),
  ],
);

// One payslip row per (staff, pay_month). The unique index makes
// generateMonth idempotent. components_snapshot is the durable record of
// allowances/deductions at generation time — historic payslips stay
// stable when the structure later changes. status='paid' rows are LOCKED
// against re-generation (the generator skips them).
export const salaryPayments = pgTable(
  "salary_payments",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    staffId: text("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "restrict" }),
    branchId: text("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    payMonth: text("pay_month").notNull(),
    basicSalary: numeric("basic_salary", { precision: 10, scale: 2 }).notNull(),
    allowancesTotal: numeric("allowances_total", { precision: 10, scale: 2 })
      .notNull()
      .default("0"),
    deductionsTotal: numeric("deductions_total", { precision: 10, scale: 2 })
      .notNull()
      .default("0"),
    advanceDeduction: numeric("advance_deduction", { precision: 10, scale: 2 })
      .notNull()
      .default("0"),
    attendanceDeduction: numeric("attendance_deduction", {
      precision: 10,
      scale: 2,
    })
      .notNull()
      .default("0"),
    netPay: numeric("net_pay", { precision: 10, scale: 2 }).notNull(),
    status: salaryPaymentStatusEnum("status").notNull().default("unpaid"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    paidMethod: text("paid_method"),
    notes: text("notes"),
    // Array of { kind: 'allowance' | 'deduction', label, amount }.
    // Drives the payslip print so historic payslips never shift.
    componentsSnapshot: jsonb("components_snapshot")
      .$type<
        {
          kind: "allowance" | "deduction";
          label: string;
          amount: string;
        }[]
      >()
      .notNull()
      .default(sql`'[]'::jsonb`),
    createdByUserId: text("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("salary_payments_staff_month_uniq").on(
      table.staffId,
      table.payMonth,
    ),
    index("salary_payments_branch_month_idx").on(table.branchId, table.payMonth),
  ],
);

export type ExpenseCategory = typeof expenseCategories.$inferSelect;
export type NewExpenseCategory = typeof expenseCategories.$inferInsert;
export type Expense = typeof expenses.$inferSelect;
export type NewExpense = typeof expenses.$inferInsert;
export type StaffSalaryStructure = typeof staffSalaryStructures.$inferSelect;
export type NewStaffSalaryStructure =
  typeof staffSalaryStructures.$inferInsert;
export type StaffSalaryComponent = typeof staffSalaryComponents.$inferSelect;
export type NewStaffSalaryComponent =
  typeof staffSalaryComponents.$inferInsert;
export type StaffAdvance = typeof staffAdvances.$inferSelect;
export type NewStaffAdvance = typeof staffAdvances.$inferInsert;
export type SalaryPayment = typeof salaryPayments.$inferSelect;
export type NewSalaryPayment = typeof salaryPayments.$inferInsert;
