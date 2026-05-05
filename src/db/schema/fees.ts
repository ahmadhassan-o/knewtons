// Phase B: Fees & Vouchers — schema. The voucher / payment surface lands
// in 9b; this file scopes the institution-side configuration (categories,
// per-class structures, concessions) so the vouchers UI has something to
// build off.
//
//   fee_categories     — the names of the fees a branch charges
//                        ("Tuition", "Transport"). Branch-scoped because
//                        different campuses charge different things.
//   fee_structures     — per-class amounts for a category in a given
//                        academic year. The class FK is required so the
//                        structure dies with its class; year FK is
//                        restricted (we keep history).
//   fee_concessions    — institution-wide discount definitions. Apply to
//                        all categories by default; can be scoped to a
//                        list of fee_category codes.
//   student_concessions — which student is entitled to which concession.
import {
  pgTable,
  text,
  timestamp,
  boolean,
  integer,
  pgEnum,
  numeric,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createId } from "@paralleldrive/cuid2";
import { institutions } from "./institutions";
import { branches } from "./branches";
import { classes } from "./classes";
import { academicYears } from "./academics";
import { students } from "./people";
import { users } from "./auth";

export const feeCategoryTypeEnum = pgEnum("fee_category_type", [
  "monthly",
  "one_time",
  "term",
  "annual",
]);

export const feeConcessionTypeEnum = pgEnum("fee_concession_type", [
  "sibling",
  "scholarship",
  "staff_child",
  "custom",
]);

export const feeDiscountTypeEnum = pgEnum("fee_discount_type", [
  "percentage",
  "fixed_amount",
]);

export const feeCategories = pgTable(
  "fee_categories",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    branchId: text("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    code: text("code").notNull(),
    type: feeCategoryTypeEnum("type").notNull(),
    defaultAmount: numeric("default_amount", { precision: 10, scale: 2 }),
    isActive: boolean("is_active").notNull().default(true),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("fee_categories_branch_code_uniq").on(
      table.branchId,
      table.code,
    ),
  ],
);

export const feeStructures = pgTable(
  "fee_structures",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    classId: text("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    feeCategoryId: text("fee_category_id")
      .notNull()
      .references(() => feeCategories.id, { onDelete: "restrict" }),
    academicYearId: text("academic_year_id")
      .notNull()
      .references(() => academicYears.id, { onDelete: "restrict" }),
    amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
    dueDayOfMonth: integer("due_day_of_month").notNull().default(10),
    finePerDay: numeric("fine_per_day", { precision: 10, scale: 2 })
      .notNull()
      .default("0"),
    fineAfterDays: integer("fine_after_days").notNull().default(7),
    fineMaxAmount: numeric("fine_max_amount", { precision: 10, scale: 2 }),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("fee_structures_class_category_year_uniq").on(
      table.classId,
      table.feeCategoryId,
      table.academicYearId,
    ),
  ],
);

export const feeConcessions = pgTable("fee_concessions", {
  id: text("id").primaryKey().$defaultFn(() => createId()),
  institutionId: text("institution_id")
    .notNull()
    .references(() => institutions.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  type: feeConcessionTypeEnum("type").notNull(),
  discountType: feeDiscountTypeEnum("discount_type").notNull(),
  discountValue: numeric("discount_value", { precision: 10, scale: 2 }).notNull(),
  // Empty array = applies to every category. Otherwise list of fee_category
  // *codes* (not IDs) — codes survive across branches so a "TUITION" code
  // works whether the institution has one branch or twelve.
  appliesToCategories: text("applies_to_categories").array().notNull().default([]),
  isAutoApply: boolean("is_auto_apply").notNull().default(false),
  // JSON stringified rule blob. Examples:
  //   sibling:  {"min_siblings": 2}
  //   staff:    {"requires_staff_parent": true}
  // We don't validate this at the DB level — the application owns the
  // shape. Auto-apply procedures consult this when deciding eligibility.
  criteriaJson: text("criteria_json"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const studentConcessions = pgTable(
  "student_concessions",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    concessionId: text("concession_id")
      .notNull()
      .references(() => feeConcessions.id, { onDelete: "cascade" }),
    appliedByUserId: text("applied_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    appliedAt: timestamp("applied_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    isActive: boolean("is_active").notNull().default(true),
  },
  (table) => [
    uniqueIndex("student_concessions_student_concession_uniq").on(
      table.studentId,
      table.concessionId,
    ),
  ],
);

// Institution-wide fee templates. Owners define a standard schedule once
// and apply it to any branch's class. The lines reference fee_categories
// by *code* so a template authored against TUITION/TRANSPORT works at
// any branch that owns those codes; applyToClass refuses if a branch is
// missing one.
export const feeTemplates = pgTable(
  "fee_templates",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    institutionId: text("institution_id")
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    targetClassLevels: text("target_class_levels").array().notNull().default([]),
    isActive: boolean("is_active").notNull().default(true),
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
    uniqueIndex("fee_templates_institution_name_uniq").on(
      table.institutionId,
      table.name,
    ),
  ],
);

export const feeTemplateLines = pgTable("fee_template_lines", {
  id: text("id").primaryKey().$defaultFn(() => createId()),
  templateId: text("template_id")
    .notNull()
    .references(() => feeTemplates.id, { onDelete: "cascade" }),
  feeCategoryCode: text("fee_category_code").notNull(),
  amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
  dueDayOfMonth: integer("due_day_of_month").notNull().default(10),
  finePerDay: numeric("fine_per_day", { precision: 10, scale: 2 })
    .notNull()
    .default("0"),
  fineAfterDays: integer("fine_after_days").notNull().default(7),
  displayOrder: integer("display_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type FeeTemplate = typeof feeTemplates.$inferSelect;
export type NewFeeTemplate = typeof feeTemplates.$inferInsert;
export type FeeTemplateLine = typeof feeTemplateLines.$inferSelect;
export type NewFeeTemplateLine = typeof feeTemplateLines.$inferInsert;

export type FeeCategory = typeof feeCategories.$inferSelect;
export type NewFeeCategory = typeof feeCategories.$inferInsert;
export type FeeStructure = typeof feeStructures.$inferSelect;
export type NewFeeStructure = typeof feeStructures.$inferInsert;
export type FeeConcession = typeof feeConcessions.$inferSelect;
export type NewFeeConcession = typeof feeConcessions.$inferInsert;
export type StudentConcession = typeof studentConcessions.$inferSelect;
export type NewStudentConcession = typeof studentConcessions.$inferInsert;
