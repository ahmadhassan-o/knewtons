// Beta-feedback bucket. Anyone signed in can submit; platform admins
// triage at /admin/feedback.
//
// `institution_id` is denormalised from the user's primary membership
// at submit time so the admin list can show "which tenant" without a
// per-row membership lookup. Both FKs are set-null on delete so we
// don't lose feedback rows when a tenant or user is purged.
//
// `screenshot_urls` is a Postgres text[] (not jsonb) because the only
// thing we ever do with it is iterate to render thumbnails — array
// semantics fit better than a jsonb blob. `severity` is only meaningful
// when type='bug'; the application allows null for the other types.
import {
  pgTable,
  text,
  timestamp,
  pgEnum,
} from "drizzle-orm/pg-core";
import { createId } from "@paralleldrive/cuid2";
import { users } from "./auth";
import { institutions } from "./institutions";

export const feedbackTypeEnum = pgEnum("feedback_type", [
  "bug",
  "feature",
  "feedback",
]);

export const feedbackSeverityEnum = pgEnum("feedback_severity", [
  "low",
  "medium",
  "high",
  "critical",
]);

export const feedbackStatusEnum = pgEnum("feedback_status", [
  "new",
  "in_progress",
  "resolved",
  "wont_fix",
]);

export const feedback = pgTable("feedback", {
  id: text("id").primaryKey().$defaultFn(() => createId()),
  userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
  institutionId: text("institution_id").references(() => institutions.id, {
    onDelete: "set null",
  }),
  type: feedbackTypeEnum("type").notNull(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  severity: feedbackSeverityEnum("severity"),
  // Empty array — not null — is the default. Lets the UI iterate
  // without a null check.
  screenshotUrls: text("screenshot_urls").array().notNull().default([]),
  videoUrl: text("video_url"),
  pageUrl: text("page_url"),
  userAgent: text("user_agent"),
  status: feedbackStatusEnum("status").notNull().default("new"),
  adminNotes: text("admin_notes"),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  resolvedByUserId: text("resolved_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Feedback = typeof feedback.$inferSelect;
export type NewFeedback = typeof feedback.$inferInsert;
