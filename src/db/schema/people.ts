// People-module tables: students, guardians, staff, and their joins. Phase A
// of the operational data model. Anchors:
//   - students FK to branches with onDelete restrict — student records survive
//     a branch being purged so we don't lose enrolment history.
//   - guardians FK to institutions (not branches) so a parent with kids in
//     two campuses owns one record across them.
//   - student_classes is the year-by-year history; classes/sections on the
//     student row are denormalised mirrors of the active row for fast reads.
//   - staff FK to institutions; branch_id is a current-primary pointer that
//     can be nulled if the staff member transfers / becomes unassigned.
//   - admission_inquiries is funnel-level; on conversion we point
//     converted_to_student_id at the freshly-created student.
//   - documents is polymorphic across the four entity types (student / staff
//     / guardian / inquiry); the FK is enforced at the application layer.
import {
  pgTable,
  text,
  timestamp,
  boolean,
  integer,
  date,
  pgEnum,
  numeric,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { createId } from "@paralleldrive/cuid2";
import { institutions } from "./institutions";
import { branches } from "./branches";
import { classes, sections } from "./classes";
import { academicYears } from "./academics";
import { users } from "./auth";

export const genderEnum = pgEnum("person_gender", ["male", "female", "other"]);

export const admissionStatusEnum = pgEnum("admission_status", [
  "enrolled",
  "withdrawn",
  "transferred_out",
  "inactive",
  "passed_out",
]);

export const guardianRelationshipEnum = pgEnum("guardian_relationship", [
  "father",
  "mother",
  "brother",
  "sister",
  "uncle",
  "aunt",
  "grandfather",
  "grandmother",
  "guardian",
  "other",
]);

export const employmentStatusEnum = pgEnum("employment_status", [
  "active",
  "on_leave",
  "resigned",
  "terminated",
]);

export const yearEndStatusEnum = pgEnum("year_end_admission_status", [
  "enrolled",
  "promoted",
  "failed",
  "withdrawn",
  "transferred",
]);

export const inquirySourceEnum = pgEnum("inquiry_source", [
  "walk_in",
  "phone",
  "referral",
  "website",
  "social_media",
  "other",
]);

export const inquiryStatusEnum = pgEnum("inquiry_status", [
  "new",
  "contacted",
  "test_scheduled",
  "tested",
  "admitted",
  "rejected",
  "withdrew",
]);

export const documentEntityTypeEnum = pgEnum("document_entity_type", [
  "student",
  "staff",
  "guardian",
  "inquiry",
]);

export const documentCategoryEnum = pgEnum("document_category", [
  "identification",
  "academic",
  "medical",
  "legal",
  "other",
]);

export const students = pgTable(
  "students",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    branchId: text("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    grNumber: text("gr_number").notNull(),
    bForm: text("b_form"),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    dateOfBirth: date("date_of_birth").notNull(),
    gender: genderEnum("gender").notNull(),
    religion: text("religion"),
    bloodGroup: text("blood_group"),
    nationality: text("nationality").notNull().default("Pakistani"),
    photoUrl: text("photo_url"),
    address: text("address"),
    currentClassId: text("current_class_id").references(() => classes.id, {
      onDelete: "set null",
    }),
    currentSectionId: text("current_section_id").references(() => sections.id, {
      onDelete: "set null",
    }),
    rollNumber: integer("roll_number"),
    admissionDate: date("admission_date"),
    admissionStatus: admissionStatusEnum("admission_status")
      .notNull()
      .default("enrolled"),
    withdrawalDate: date("withdrawal_date"),
    withdrawalReason: text("withdrawal_reason"),
    previousSchool: text("previous_school"),
    medicalNotes: text("medical_notes"),
    emergencyContact: text("emergency_contact"),
    pickupAuthorized: text("pickup_authorized").array(),
    // Phase J — soft delete. A non-null deleted_at hides the row from
    // every default-listing query (lists, vouchers, attendance rosters,
    // reports, auto triggers). Restoration clears these columns.
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedByUserId: text("deleted_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    deleteReason: text("delete_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // Roll numbers unique per (branch, section) — only enforced when both
    // section and roll are present. Postgres treats NULLs as distinct in
    // unique indexes, so the index acts as a partial automatically.
    uniqueIndex("students_branch_section_roll_uniq").on(
      table.branchId,
      table.currentSectionId,
      table.rollNumber,
    ),
    // Hot path is "alive students" — a partial index on deleted_at IS
    // NULL keeps lookups against active rosters cheap.
    index("students_deleted_at_idx")
      .on(table.deletedAt)
      .where(sql`deleted_at is null`),
  ],
);

export const guardians = pgTable("guardians", {
  id: text("id").primaryKey().$defaultFn(() => createId()),
  institutionId: text("institution_id")
    .notNull()
    .references(() => institutions.id, { onDelete: "cascade" }),
  cnic: text("cnic"),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  relationship: guardianRelationshipEnum("relationship").notNull(),
  occupation: text("occupation"),
  phonePrimary: text("phone_primary").notNull(),
  phoneSecondary: text("phone_secondary"),
  email: text("email"),
  address: text("address"),
  isPrimaryContact: boolean("is_primary_contact").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const studentGuardians = pgTable(
  "student_guardians",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    guardianId: text("guardian_id")
      .notNull()
      .references(() => guardians.id, { onDelete: "cascade" }),
    relationshipToStudent: text("relationship_to_student").notNull(),
    canPickup: boolean("can_pickup").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("student_guardians_student_guardian_uniq").on(
      table.studentId,
      table.guardianId,
    ),
  ],
);

export const staff = pgTable(
  "staff",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    institutionId: text("institution_id")
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    branchId: text("branch_id").references(() => branches.id, {
      onDelete: "set null",
    }),
    // Linked user account when the staff member needs to sign in (teachers,
    // class teachers, branch admins, accountants, etc). Janitors and other
    // non-login staff leave this null.
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    staffIdNumber: text("staff_id_number").notNull(),
    cnic: text("cnic"),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    dateOfBirth: date("date_of_birth"),
    gender: genderEnum("gender"),
    phonePrimary: text("phone_primary").notNull(),
    phoneSecondary: text("phone_secondary"),
    email: text("email"),
    address: text("address"),
    photoUrl: text("photo_url"),
    designation: text("designation").notNull(),
    department: text("department"),
    isTeaching: boolean("is_teaching").notNull().default(true),
    qualifications: text("qualifications"),
    joiningDate: date("joining_date").notNull(),
    employmentStatus: employmentStatusEnum("employment_status")
      .notNull()
      .default("active"),
    // Salary / bank details are sensitive — surface only to roles with HR
    // permission. Encryption-at-rest TODO when payroll lands.
    salary: numeric("salary", { precision: 10, scale: 2 }),
    bankAccount: text("bank_account"),
    emergencyContact: text("emergency_contact"),
    // Phase J — soft delete. Mirror of the students columns. A
    // non-null deleted_at hides the row from listings; restore clears
    // it. We also deactivate any memberships for the linked user
    // (mirroring staff.changeStatus → resigned/terminated).
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedByUserId: text("deleted_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    deleteReason: text("delete_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("staff_deleted_at_idx")
      .on(table.deletedAt)
      .where(sql`deleted_at is null`),
  ],
);

export const studentClasses = pgTable(
  "student_classes",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    academicYearId: text("academic_year_id")
      .notNull()
      .references(() => academicYears.id, { onDelete: "restrict" }),
    classId: text("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "restrict" }),
    sectionId: text("section_id")
      .notNull()
      .references(() => sections.id, { onDelete: "restrict" }),
    rollNumber: integer("roll_number"),
    admissionStatusAtYear: yearEndStatusEnum("admission_status_at_year")
      .notNull()
      .default("enrolled"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("student_classes_student_year_uniq").on(
      table.studentId,
      table.academicYearId,
    ),
  ],
);

export const admissionInquiries = pgTable("admission_inquiries", {
  id: text("id").primaryKey().$defaultFn(() => createId()),
  branchId: text("branch_id")
    .notNull()
    .references(() => branches.id, { onDelete: "cascade" }),
  studentFirstName: text("student_first_name").notNull(),
  studentLastName: text("student_last_name").notNull(),
  studentDateOfBirth: date("student_date_of_birth"),
  intendedClassId: text("intended_class_id").references(() => classes.id, {
    onDelete: "set null",
  }),
  parentName: text("parent_name").notNull(),
  parentPhone: text("parent_phone").notNull(),
  parentEmail: text("parent_email"),
  parentCnic: text("parent_cnic"),
  address: text("address"),
  previousSchool: text("previous_school"),
  inquirySource: inquirySourceEnum("inquiry_source").notNull().default("walk_in"),
  referredBy: text("referred_by"),
  notes: text("notes"),
  status: inquiryStatusEnum("status").notNull().default("new"),
  nextFollowupDate: date("next_followup_date"),
  assignedToUserId: text("assigned_to_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  convertedToStudentId: text("converted_to_student_id").references(
    () => students.id,
    { onDelete: "set null" },
  ),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const documents = pgTable("documents", {
  id: text("id").primaryKey().$defaultFn(() => createId()),
  // Polymorphic FK: entity_type discriminates which table entity_id points
  // at. We don't enforce the FK at the DB level (Postgres can't model it
  // cleanly); routers validate before insert and cascade on entity delete
  // via application-level cleanup.
  entityType: documentEntityTypeEnum("entity_type").notNull(),
  entityId: text("entity_id").notNull(),
  name: text("name").notNull(),
  category: documentCategoryEnum("category").notNull().default("other"),
  fileUrl: text("file_url").notNull(),
  mimeType: text("mime_type").notNull(),
  fileSizeBytes: integer("file_size_bytes").notNull(),
  uploadedByUserId: text("uploaded_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Student = typeof students.$inferSelect;
export type NewStudent = typeof students.$inferInsert;
export type Guardian = typeof guardians.$inferSelect;
export type NewGuardian = typeof guardians.$inferInsert;
export type StudentGuardian = typeof studentGuardians.$inferSelect;
export type NewStudentGuardian = typeof studentGuardians.$inferInsert;
export type Staff = typeof staff.$inferSelect;
export type NewStaff = typeof staff.$inferInsert;
export type StudentClass = typeof studentClasses.$inferSelect;
export type NewStudentClass = typeof studentClasses.$inferInsert;
export type AdmissionInquiry = typeof admissionInquiries.$inferSelect;
export type NewAdmissionInquiry = typeof admissionInquiries.$inferInsert;
export type Document = typeof documents.$inferSelect;
export type NewDocument = typeof documents.$inferInsert;
