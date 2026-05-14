// A physical location within an institution. Most operational tables (students,
// fees, attendance) will key off branch_id in addition to institution_id.
import {
  pgTable,
  text,
  timestamp,
  boolean,
  pgEnum,
  jsonb,
  time,
  integer,
} from "drizzle-orm/pg-core";
import { createId } from "@paralleldrive/cuid2";
import { institutions } from "./institutions";
import { users } from "./auth";

// Schools track per-month unpaid receipts; colleges support installment
// plans (monthly / quarterly / custom). Locked at branch create — only
// super admin can change after the fact.
export const branchTypeEnum = pgEnum("branch_type", ["school", "college"]);

export const branches = pgTable("branches", {
  id: text("id").primaryKey().$defaultFn(() => createId()),
  institutionId: text("institution_id")
    .notNull()
    .references(() => institutions.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  type: branchTypeEnum("type").notNull().default("school"),
  // Short code, owner-editable. Auto-generated from the branch name on
  // create ("Johar Town" → "JT") but the owner can override; nothing else
  // depends on the value being unique within an institution today.
  code: text("code").notNull(),
  address: text("address"),
  phone: text("phone"),
  email: text("email"),
  isHeadOffice: boolean("is_head_office").notNull().default(false),
  // Soft-deactivation. Inactive branches are hidden from operational lists
  // but their data (students, fees, exams once those land) is preserved so
  // historical records keep working.
  isActive: boolean("is_active").notNull().default(true),
  // The "in charge" person for this branch — typically a branch admin or
  // principal. Not required; null means no head assigned yet.
  headUserId: text("head_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  // Free-text principal / head-of-branch name. Independent of headUserId
  // so reception can fill it in even when the principal doesn't have a
  // login on the platform yet.
  headName: text("head_name"),
  // Working-week config. Sunday is always off (cannot be toggled on).
  // Stored as a string[] of 3-letter day codes ("mon".."sat") so we can
  // grow to Sunday-on later without a migration if rules change.
  workingDays: jsonb("working_days")
    .$type<string[]>()
    .notNull()
    .default(["mon", "tue", "wed", "thu", "fri", "sat"]),
  // Pakistani convention — Saturdays are typically a shorter day. The
  // boolean drives attendance + timetable display.
  saturdayHalfDay: boolean("saturday_half_day").notNull().default(true),
  // Default school timings — rendered on the branch dashboard and used
  // as defaults when seeding a fresh timetable. Stored as time(without
  // time zone); "08:00" / "14:00" / "11:00" are sensible defaults but
  // we leave the columns nullable so existing branches don't get
  // surprised by 8AM start times.
  schoolStartTime: time("school_start_time"),
  schoolEndTime: time("school_end_time"),
  lunchTime: time("lunch_time"),
  // Branch sign-in plumbing. login_user_id points at a service user
  // (users.kind = 'branch') whose Better-Auth account row carries the
  // hashed password. Null until the owner sets credentials.
  loginUserId: text("login_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  // Soft toggle for branch sign-in. The credential check refuses to
  // mint a session when this is false even if the password matches.
  loginEnabled: boolean("login_enabled").notNull().default(true),
  // Last successful branch sign-in. Updated by the sign-in route after
  // Better-Auth returns success.
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  // Test rollup — when true, class-test marks roll up into the formal
  // exam result card alongside exam marks. The weight column is how much
  // of the combined total tests contribute (0–50). Defaults match the
  // common Pakistani convention: tests carry 20% of the term grade.
  testsRollupEnabled: boolean("tests_rollup_enabled").notNull().default(true),
  testsWeightPercent: integer("tests_weight_percent").notNull().default(20),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Branch = typeof branches.$inferSelect;
export type NewBranch = typeof branches.$inferInsert;
