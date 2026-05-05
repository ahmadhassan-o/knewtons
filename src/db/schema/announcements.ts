// Institution-wide announcements + per-user acknowledgements. Owners
// publish from /dashboard/announcements; the AnnouncementBanner shown
// inside the owner + branch shells reads via announcement.listForUser.
//
// target_branches / target_roles are intentionally `text[]` rather than
// proper FKs — a stored role is just the role enum value, and an empty
// array means "all". This trades referential integrity for a simpler
// query shape (no join, no cascade hassle when a branch is archived).
import {
  pgTable,
  text,
  timestamp,
  boolean,
  pgEnum,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createId } from "@paralleldrive/cuid2";
import { institutions } from "./institutions";
import { users } from "./auth";

export const announcementPriorityEnum = pgEnum("announcement_priority", [
  "low",
  "normal",
  "high",
  "urgent",
]);

export const announcements = pgTable("announcements", {
  id: text("id").primaryKey().$defaultFn(() => createId()),
  institutionId: text("institution_id")
    .notNull()
    .references(() => institutions.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  body: text("body").notNull(),
  priority: announcementPriorityEnum("priority").notNull().default("normal"),
  targetBranches: text("target_branches").array().notNull().default([]),
  targetRoles: text("target_roles").array().notNull().default([]),
  createdByUserId: text("created_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  publishedAt: timestamp("published_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const announcementAcknowledgements = pgTable(
  "announcement_acknowledgements",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    announcementId: text("announcement_id")
      .notNull()
      .references(() => announcements.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("announcement_acks_announcement_user_uniq").on(
      table.announcementId,
      table.userId,
    ),
  ],
);

export type Announcement = typeof announcements.$inferSelect;
export type NewAnnouncement = typeof announcements.$inferInsert;
export type AnnouncementAcknowledgement =
  typeof announcementAcknowledgements.$inferSelect;
export type NewAnnouncementAcknowledgement =
  typeof announcementAcknowledgements.$inferInsert;
