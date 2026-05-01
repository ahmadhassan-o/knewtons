// The tenancy spine. Every tenant-scoped table downstream FKs to `institutions.id`.
// `slug` powers <slug>.knewtons.pk; `customDomain` (when verified) powers vanity hosts.
import { pgTable, text, timestamp, jsonb, pgEnum } from "drizzle-orm/pg-core";
import { createId } from "@paralleldrive/cuid2";
import { subscriptionStatusEnum } from "./billing";

export const institutionPlanEnum = pgEnum("institution_plan", [
  "free",
  "starter",
  "pro",
  "enterprise",
]);

export const institutionStatusEnum = pgEnum("institution_status", [
  "active",
  "suspended",
]);

export const institutions = pgTable("institutions", {
  id: text("id").primaryKey().$defaultFn(() => createId()),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  customDomain: text("custom_domain").unique(),
  customDomainVerifiedAt: timestamp("custom_domain_verified_at", { withTimezone: true }),
  plan: institutionPlanEnum("plan").notNull().default("free"),
  status: institutionStatusEnum("status").notNull().default("active"),
  // Denormalised mirrors of subscriptions.status / trial_ends_at so middleware
  // can gate access without a join. Application code (tRPC procedures) keeps
  // these in sync; we deliberately did not add DB triggers.
  subscriptionStatus: subscriptionStatusEnum("subscription_status").notNull().default("trialing"),
  trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }),
  branding: jsonb("branding_jsonb").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Institution = typeof institutions.$inferSelect;
export type NewInstitution = typeof institutions.$inferInsert;
