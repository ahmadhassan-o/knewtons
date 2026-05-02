// Academic year + grading scaffold. Owners pick the institution's exam model
// and default grading scale during onboarding; everything downstream
// (exams, result cards, transcripts) keys off these.
//
//   academic_years   — each tenant has 1+ academic year rows; exactly one is
//                      active at a time. The active row drives admissions,
//                      class sections, exam terms, and result cards.
//   grading_scales   — IBCC, HEC GPA, Cambridge, etc. System scales
//                      (institution_id IS NULL) are seeded; tenants can also
//                      author custom ones (institution_id NOT NULL).
//   grade_bands      — the rows under a scale: grade letter + percent range
//                      + GP + pass flag.
import {
  pgTable,
  text,
  timestamp,
  boolean,
  integer,
  date,
  pgEnum,
  numeric,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createId } from "@paralleldrive/cuid2";
import { institutions } from "./institutions";

export const examModelEnum = pgEnum("exam_model", [
  "annual",
  "term_with_final",
  "term_weighted",
  "semester",
  "continuous",
]);

export const gradingScaleTypeEnum = pgEnum("grading_scale_type", [
  "letter",
  "gpa",
  "descriptive",
]);

// We declare grading_scales BEFORE academic_years because academic_years FKs
// to it (default scale per academic year). grade_bands FKs to grading_scales.
export const gradingScales = pgTable(
  "grading_scales",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    // null = system scale (seeded, available to every tenant). Otherwise a
    // tenant-authored custom scale.
    institutionId: text("institution_id").references(() => institutions.id, {
      onDelete: "cascade",
    }),
    code: text("code").notNull(),
    name: text("name").notNull(),
    scaleType: gradingScaleTypeEnum("scale_type").notNull(),
    isSystem: boolean("is_system").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // System scales have NULL institution_id and unique `code`. Tenant scales
    // get uniqueness scoped per-institution. Postgres treats NULL as distinct
    // in unique indexes, so a partial unique on (code) WHERE institution_id IS
    // NULL would be cleaner — but a composite over the nullable column is
    // simpler and sufficient since duplicates within a tenant are still
    // blocked. Two tenants having a "custom_a" code is fine.
    uniqueIndex("grading_scales_inst_code_uniq").on(
      table.institutionId,
      table.code,
    ),
  ],
);

export const gradeBands = pgTable(
  "grade_bands",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    gradingScaleId: text("grading_scale_id")
      .notNull()
      .references(() => gradingScales.id, { onDelete: "cascade" }),
    grade: text("grade").notNull(),
    // Grade points are rendered with two decimals (4.00, 3.67). Drizzle's
    // numeric returns a string; the application formats for display.
    gp: numeric("gp", { precision: 4, scale: 2 }),
    minPct: numeric("min_pct", { precision: 5, scale: 2 }).notNull(),
    maxPct: numeric("max_pct", { precision: 5, scale: 2 }).notNull(),
    isPass: boolean("is_pass").notNull().default(true),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("grade_bands_scale_grade_uniq").on(
      table.gradingScaleId,
      table.grade,
    ),
  ],
);

export const academicYears = pgTable("academic_years", {
  id: text("id").primaryKey().$defaultFn(() => createId()),
  institutionId: text("institution_id")
    .notNull()
    .references(() => institutions.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  startDate: date("start_date").notNull(),
  endDate: date("end_date").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  examModel: examModelEnum("exam_model").notNull(),
  // Default grading scale used by exams in this academic year unless an
  // individual exam overrides it. Nullable: institutions can pick a scale
  // later from /admin's grading-scales page.
  defaultGradingScaleId: text("default_grading_scale_id").references(
    () => gradingScales.id,
    { onDelete: "set null" },
  ),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type AcademicYear = typeof academicYears.$inferSelect;
export type NewAcademicYear = typeof academicYears.$inferInsert;
export type GradingScale = typeof gradingScales.$inferSelect;
export type NewGradingScale = typeof gradingScales.$inferInsert;
export type GradeBand = typeof gradeBands.$inferSelect;
export type NewGradeBand = typeof gradeBands.$inferInsert;
