// Phase D — Exams. Six tables drive setup, marks entry, results
// computation, and result-card generation:
//
//   subjects        — institution-scoped catalog (Maths, Urdu, …).
//   class_subjects  — which subjects each class teaches + default
//                     max/passing marks.
//   exams           — an exam event (term, mid, annual, …). Re-uses the
//                     existing examModelEnum from academics.ts so a
//                     tenant's chosen exam-model wires through.
//   exam_subjects   — per-class subject configuration for a given exam:
//                     overrides max/passing + exam date + weight.
//   student_marks   — one row per (exam_subject, student); marks_obtained
//                     null means the cell hasn't been entered yet, and
//                     is_absent flags the student as absent (the report
//                     treats absent like fail unless excused upstream).
//   exam_results    — cached row computed when an exam is published.
//                     Stored so result cards / class lists don't re-run
//                     the aggregation on every load.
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
import { branches } from "./branches";
import { classes } from "./classes";
import { academicYears, gradeBands, examModelEnum } from "./academics";
import { academicTerms } from "./academic-terms";
import { students } from "./people";
import { users } from "./auth";

export const examStatusEnum = pgEnum("exam_status", [
  "planned",
  "in_progress",
  "marks_entry",
  "published",
  "archived",
]);

export const resultStatusEnum = pgEnum("exam_result_status", [
  "pass",
  "fail",
  "compartment",
  "absent",
]);

export const subjects = pgTable(
  "subjects",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    institutionId: text("institution_id")
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    code: text("code").notNull(),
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
    uniqueIndex("subjects_institution_code_uniq").on(
      table.institutionId,
      table.code,
    ),
  ],
);

export const classSubjects = pgTable(
  "class_subjects",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    classId: text("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    subjectId: text("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "restrict" }),
    maxMarks: integer("max_marks").notNull().default(100),
    passingMarks: integer("passing_marks").notNull().default(33),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("class_subjects_class_subject_uniq").on(
      table.classId,
      table.subjectId,
    ),
  ],
);

export const exams = pgTable("exams", {
  id: text("id").primaryKey().$defaultFn(() => createId()),
  branchId: text("branch_id")
    .notNull()
    .references(() => branches.id, { onDelete: "cascade" }),
  academicYearId: text("academic_year_id")
    .notNull()
    .references(() => academicYears.id, { onDelete: "restrict" }),
  // Nullable so legacy exams created before terms shipped continue to
  // work — they just don't pull any test rollup.
  academicTermId: text("academic_term_id").references(() => academicTerms.id, {
    onDelete: "set null",
  }),
  name: text("name").notNull(),
  examType: examModelEnum("exam_type").notNull(),
  termNumber: integer("term_number"),
  weightPercentage: numeric("weight_percentage", {
    precision: 5,
    scale: 2,
  }),
  startDate: date("start_date"),
  endDate: date("end_date"),
  resultPublishDate: date("result_publish_date"),
  isResultsPublished: boolean("is_results_published")
    .notNull()
    .default(false),
  status: examStatusEnum("status").notNull().default("planned"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const examSubjects = pgTable(
  "exam_subjects",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    examId: text("exam_id")
      .notNull()
      .references(() => exams.id, { onDelete: "cascade" }),
    classId: text("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "restrict" }),
    subjectId: text("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "restrict" }),
    maxMarks: integer("max_marks").notNull(),
    passingMarks: integer("passing_marks").notNull(),
    weightInTotal: numeric("weight_in_total", {
      precision: 5,
      scale: 2,
    })
      .notNull()
      .default("100"),
    examDate: date("exam_date"),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("exam_subjects_exam_class_subject_uniq").on(
      table.examId,
      table.classId,
      table.subjectId,
    ),
  ],
);

export const studentMarks = pgTable(
  "student_marks",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    examSubjectId: text("exam_subject_id")
      .notNull()
      .references(() => examSubjects.id, { onDelete: "cascade" }),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    marksObtained: numeric("marks_obtained", { precision: 6, scale: 2 }),
    isAbsent: boolean("is_absent").notNull().default(false),
    remarks: text("remarks"),
    enteredByUserId: text("entered_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    enteredAt: timestamp("entered_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("student_marks_exam_subject_student_uniq").on(
      table.examSubjectId,
      table.studentId,
    ),
  ],
);

export const examResults = pgTable(
  "exam_results",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    examId: text("exam_id")
      .notNull()
      .references(() => exams.id, { onDelete: "cascade" }),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    classId: text("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "restrict" }),
    totalMarksObtained: numeric("total_marks_obtained", {
      precision: 8,
      scale: 2,
    }).notNull(),
    totalMaxMarks: numeric("total_max_marks", {
      precision: 8,
      scale: 2,
    }).notNull(),
    percentage: numeric("percentage", { precision: 5, scale: 2 }).notNull(),
    gpa: numeric("gpa", { precision: 3, scale: 2 }),
    letterGrade: text("letter_grade"),
    gradeBandId: text("grade_band_id").references(() => gradeBands.id, {
      onDelete: "set null",
    }),
    positionInClass: integer("position_in_class"),
    positionInSection: integer("position_in_section"),
    resultStatus: resultStatusEnum("result_status").notNull(),
    subjectsFailed: integer("subjects_failed").notNull().default(0),
    principalRemarks: text("principal_remarks"),
    classTeacherRemarks: text("class_teacher_remarks"),
    computedAt: timestamp("computed_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    isPublished: boolean("is_published").notNull().default(false),
  },
  (table) => [
    uniqueIndex("exam_results_exam_student_uniq").on(
      table.examId,
      table.studentId,
    ),
  ],
);

// Per-student-per-subject test rollup attached to a formal exam. Rows
// are auto-populated from class_test_results for the exam's academic
// term, but the operator can override any cell (is_manual_override
// flips to true so a re-compute won't trample their edit). Subject is
// tracked by both id (when the catalog has the subject) and free-text
// name (matches the class_test_subjects fallback for ad-hoc subjects).
export const examTestRollupMarks = pgTable(
  "exam_test_rollup_marks",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    examId: text("exam_id")
      .notNull()
      .references(() => exams.id, { onDelete: "cascade" }),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    subjectId: text("subject_id").references(() => subjects.id, {
      onDelete: "set null",
    }),
    subjectName: text("subject_name").notNull(),
    testTotalMarks: numeric("test_total_marks", { precision: 8, scale: 2 })
      .notNull()
      .default("0"),
    testObtainedMarks: numeric("test_obtained_marks", {
      precision: 8,
      scale: 2,
    })
      .notNull()
      .default("0"),
    isManualOverride: boolean("is_manual_override").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("exam_test_rollup_exam_student_subject_uniq").on(
      table.examId,
      table.studentId,
      table.subjectName,
    ),
  ],
);

export type ExamTestRollupMark = typeof examTestRollupMarks.$inferSelect;
export type NewExamTestRollupMark = typeof examTestRollupMarks.$inferInsert;

export type Subject = typeof subjects.$inferSelect;
export type NewSubject = typeof subjects.$inferInsert;
export type ClassSubject = typeof classSubjects.$inferSelect;
export type NewClassSubject = typeof classSubjects.$inferInsert;
export type Exam = typeof exams.$inferSelect;
export type NewExam = typeof exams.$inferInsert;
export type ExamSubject = typeof examSubjects.$inferSelect;
export type NewExamSubject = typeof examSubjects.$inferInsert;
export type StudentMarks = typeof studentMarks.$inferSelect;
export type NewStudentMarks = typeof studentMarks.$inferInsert;
export type ExamResult = typeof examResults.$inferSelect;
export type NewExamResult = typeof examResults.$inferInsert;
