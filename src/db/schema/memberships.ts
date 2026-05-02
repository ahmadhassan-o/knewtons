// User ↔ institution role mapping. A single user can hold multiple roles across
// branches/institutions. branchId NULL means the role is institution-wide
// (e.g. an owner who can act across every branch).
import { pgTable, text, timestamp, boolean, pgEnum, uniqueIndex } from "drizzle-orm/pg-core";
import { createId } from "@paralleldrive/cuid2";
import { users } from "./auth";
import { institutions } from "./institutions";
import { branches } from "./branches";

export const membershipRoleEnum = pgEnum("membership_role", [
  "owner",
  "branch_admin",
  "accountant",
  "receptionist",
  "academic_coordinator",
  "teacher",
  "class_teacher",
  "hr",
  "student",
  "parent",
]);

export const memberships = pgTable(
  "memberships",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    institutionId: text("institution_id")
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    branchId: text("branch_id").references(() => branches.id, { onDelete: "cascade" }),
    role: membershipRoleEnum("role").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    // Invite metadata. `acceptedAt = null` means the invitee hasn't signed
    // in yet; once they do, set it to the timestamp of first sign-in. The
    // owner who sent the invite is recorded so we can show "invited by"
    // attribution and audit suspicious activity.
    invitedAt: timestamp("invited_at", { withTimezone: true }),
    invitedByUserId: text("invited_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    // Set to true once the invitee uses the temp password. We rotate /
    // surface this so an owner can resend a fresh password if it leaks.
    tempPasswordUsed: boolean("temp_password_used").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("memberships_user_institution_branch_role_uniq").on(
      table.userId,
      table.institutionId,
      table.branchId,
      table.role,
    ),
  ],
);

export type Membership = typeof memberships.$inferSelect;
export type NewMembership = typeof memberships.$inferInsert;
