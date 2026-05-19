// The tenancy spine. Every tenant-scoped table downstream FKs to `institutions.id`.
// `slug` powers <slug>.knewtons.pk; `customDomain` (when verified) powers vanity hosts.
import { pgTable, text, timestamp, jsonb, pgEnum, boolean } from "drizzle-orm/pg-core";
import { createId } from "@paralleldrive/cuid2";
import { subscriptionStatusEnum } from "./billing";

export const institutionStatusEnum = pgEnum("institution_status", [
  "active",
  "suspended",
]);

// What kind of institution this is — drives presets in the onboarding wizard
// (default exam model, default grading scale, default class names).
export const institutionTypeEnum = pgEnum("institution_type", [
  "school",
  "college",
  "school_and_college",
]);

export const institutions = pgTable("institutions", {
  id: text("id").primaryKey().$defaultFn(() => createId()),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  customDomain: text("custom_domain").unique(),
  customDomainVerifiedAt: timestamp("custom_domain_verified_at", { withTimezone: true }),
  status: institutionStatusEnum("status").notNull().default("active"),
  // Denormalised mirrors of subscriptions.status / trial_ends_at so middleware
  // can gate access without a join. Application code (tRPC procedures) keeps
  // these in sync; we deliberately did not add DB triggers.
  subscriptionStatus: subscriptionStatusEnum("subscription_status").notNull().default("trialing"),
  trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }),
  // Onboarding wizard state. `onboardingCompletedAt` IS NULL means the owner
  // hasn't finished the wizard yet — the (app) layout redirects them back to
  // /onboarding so they resume where they left off. `onboardingStep` is the
  // last completed step name (welcome → institution → head_office →
  // more_branches → academic_year → team → done).
  onboardingCompletedAt: timestamp("onboarding_completed_at", { withTimezone: true }),
  onboardingStep: text("onboarding_step").notNull().default("welcome"),
  institutionType: institutionTypeEnum("institution_type"),
  country: text("country").notNull().default("PK"),
  city: text("city"),
  contactEmail: text("contact_email"),
  contactPhone: text("contact_phone"),
  // Public-facing logo. Stores the path returned by /api/upload/logo
  // (under /public/uploads/<institutionId>/...) — when we move user uploads
  // to S3/R2 this becomes a fully-qualified URL without a schema change.
  logoUrl: text("logo_url"),
  // Hex colour the tenant chose to override the default moss primary. UI
  // applies it as a CSS variable override; null means use the brand default.
  primaryColorOverride: text("primary_color_override"),
  // Hex colour for the warm accent (CTAs / highlights). Mirrors
  // primaryColorOverride: null = use the brand default (#FFB547).
  accentColorOverride: text("accent_color_override"),
  branding: jsonb("branding_jsonb").$type<Record<string, unknown>>().notNull().default({}),
  // Phase K — Accounts. When true, branch-recorded expenses land in
  // status='pending' and require owner approval before they're treated
  // as real spend. Default false (most schools just want the audit trail).
  expensesApprovalRequired: boolean("expenses_approval_required")
    .notNull()
    .default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Institution = typeof institutions.$inferSelect;
export type NewInstitution = typeof institutions.$inferInsert;
