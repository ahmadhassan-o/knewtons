// Phase C — Attendance. Three tables drive daily marking and the device
// integration runway:
//
//   attendance_sessions  — one row per (section, date). Marking either
//                          starts here or auto-creates one on first mark.
//                          locked = no further edits without an explicit
//                          unlock from a higher role.
//   attendance_records   — one row per (session, student). Status defaults
//                          to "not_marked" so the marking grid can show
//                          un-touched students explicitly.
//   attendance_devices   — biometric / RFID / QR scaffolding. The actual
//                          device sends an API key (hashed at rest) +
//                          studentId; we resolve to today's session and
//                          mark via the same record table.
import {
  pgTable,
  text,
  timestamp,
  boolean,
  pgEnum,
  date,
  time,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createId } from "@paralleldrive/cuid2";
import { branches } from "./branches";
import { classes, sections } from "./classes";
import { academicYears } from "./academics";
import { students } from "./people";
import { users } from "./auth";

export const attendanceLockStatusEnum = pgEnum("attendance_lock_status", [
  "open",
  "locked",
]);

export const attendanceStatusEnum = pgEnum("attendance_status", [
  "present",
  "absent",
  "late",
  "half_day",
  "excused",
  "not_marked",
]);

export const attendanceMarkedViaEnum = pgEnum("attendance_marked_via", [
  "manual",
  "biometric",
  "rfid",
  "qr",
]);

export const attendanceDeviceTypeEnum = pgEnum("attendance_device_type", [
  "biometric",
  "rfid",
  "qr_scanner",
]);

export const attendanceSessions = pgTable(
  "attendance_sessions",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    branchId: text("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "cascade" }),
    classId: text("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "restrict" }),
    sectionId: text("section_id")
      .notNull()
      .references(() => sections.id, { onDelete: "restrict" }),
    academicYearId: text("academic_year_id")
      .notNull()
      .references(() => academicYears.id, { onDelete: "restrict" }),
    date: date("date").notNull(),
    markedByUserId: text("marked_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    markedAt: timestamp("marked_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lockStatus: attendanceLockStatusEnum("lock_status")
      .notNull()
      .default("open"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("attendance_sessions_section_date_uniq").on(
      table.sectionId,
      table.date,
    ),
  ],
);

export const attendanceRecords = pgTable(
  "attendance_records",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    sessionId: text("session_id")
      .notNull()
      .references(() => attendanceSessions.id, { onDelete: "cascade" }),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    status: attendanceStatusEnum("status").notNull().default("not_marked"),
    arrivalTime: time("arrival_time"),
    notes: text("notes"),
    markedVia: attendanceMarkedViaEnum("marked_via").notNull().default("manual"),
    markedAt: timestamp("marked_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("attendance_records_session_student_uniq").on(
      table.sessionId,
      table.studentId,
    ),
  ],
);

export const attendanceDevices = pgTable("attendance_devices", {
  id: text("id").primaryKey().$defaultFn(() => createId()),
  branchId: text("branch_id")
    .notNull()
    .references(() => branches.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  deviceType: attendanceDeviceTypeEnum("device_type").notNull(),
  deviceIdentifier: text("device_identifier"),
  apiKey: text("api_key"),
  isActive: boolean("is_active").notNull().default(true),
  lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type AttendanceSession = typeof attendanceSessions.$inferSelect;
export type NewAttendanceSession = typeof attendanceSessions.$inferInsert;
export type AttendanceRecord = typeof attendanceRecords.$inferSelect;
export type NewAttendanceRecord = typeof attendanceRecords.$inferInsert;
export type AttendanceDevice = typeof attendanceDevices.$inferSelect;
export type NewAttendanceDevice = typeof attendanceDevices.$inferInsert;
