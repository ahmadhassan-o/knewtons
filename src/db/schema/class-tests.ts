// Class tests — informal, class-level assessments distinct from formal
// exams (weekly tests, monthly tests, surprise quizzes). They do NOT
// produce result cards or run through the exam status workflow; marks
// are entered once and optionally flushed to parents via SMS/WhatsApp.
//
//   class_tests           — the test event itself, scoped to a class
//                           (and optionally a single section). Soft-
//                           deleted via deleted_at.
//   class_test_subjects   — one row per subject covered, with its own
//                           max marks. Mirrors the exam_subjects shape
//                           but lighter: no weight / passing marks.
//   class_test_results    — per-student-per-subject mark, mirroring
//                           student_marks. Bulk-upserted from the
//                           record-marks screen in one transaction.
import {
  pgTable,
  text,
  timestamp,
  boolean,
  integer,
  date,
  numeric,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { createId } from "@paralleldrive/cuid2";
import { branches } from "./branches";
import { classes, sections } from "./classes";
import { subjects } from "./exams";
import { academicTerms } from "./academic-terms";
import { students } from "./people";
import { users } from "./auth";

export const classTests = pgTable(
  "class_tests",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    branchId: text("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "cascade" }),
    classId: text("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "restrict" }),
    // NULL section = the whole class (every section). The UI labels it
    // explicitly so the operator knows.
    sectionId: text("section_id").references(() => sections.id, {
      onDelete: "set null",
    }),
    // Optional link to an academic term. Test rollups for exam result
    // cards filter by this — tests with no term don't roll up. Older
    // tests created before terms shipped have null here.
    academicTermId: text("academic_term_id").references(() => academicTerms.id, {
      onDelete: "set null",
    }),
    name: text("name").notNull(),
    testDate: date("test_date").notNull(),
    totalMarks: integer("total_marks").notNull().default(0),
    notifyParents: boolean("notify_parents").notNull().default(false),
    notes: text("notes"),
    createdByUserId: text("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    // Soft delete. Matches the students / staff pattern: a non-null
    // deleted_at hides the row from every default listing.
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("class_tests_branch_class_idx").on(table.branchId, table.classId),
    index("class_tests_deleted_at_idx")
      .on(table.deletedAt)
      .where(sql`deleted_at is null`),
  ],
);

export const classTestSubjects = pgTable(
  "class_test_subjects",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    classTestId: text("class_test_id")
      .notNull()
      .references(() => classTests.id, { onDelete: "cascade" }),
    // Optional FK to the institution-level subjects catalog. Left
    // nullable so a teacher who wants to spin up a quick test for an
    // ad-hoc topic can use a free-text label without polluting the
    // catalog.
    subjectId: text("subject_id").references(() => subjects.id, {
      onDelete: "set null",
    }),
    subjectName: text("subject_name").notNull(),
    maxMarks: integer("max_marks").notNull(),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("class_test_subjects_test_idx").on(table.classTestId),
  ],
);

export const classTestResults = pgTable(
  "class_test_results",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    classTestId: text("class_test_id")
      .notNull()
      .references(() => classTests.id, { onDelete: "cascade" }),
    classTestSubjectId: text("class_test_subject_id")
      .notNull()
      .references(() => classTestSubjects.id, { onDelete: "cascade" }),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    // Numeric so half-marks (4.5 / 5) work. Null = not entered yet.
    marksObtained: numeric("marks_obtained", { precision: 6, scale: 2 }),
    isAbsent: boolean("is_absent").notNull().default(false),
    remarks: text("remarks"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("class_test_results_subject_student_uniq").on(
      table.classTestSubjectId,
      table.studentId,
    ),
    index("class_test_results_test_idx").on(table.classTestId),
    index("class_test_results_student_idx").on(table.studentId),
  ],
);

export type ClassTest = typeof classTests.$inferSelect;
export type NewClassTest = typeof classTests.$inferInsert;
export type ClassTestSubject = typeof classTestSubjects.$inferSelect;
export type NewClassTestSubject = typeof classTestSubjects.$inferInsert;
export type ClassTestResult = typeof classTestResults.$inferSelect;
export type NewClassTestResult = typeof classTestResults.$inferInsert;
