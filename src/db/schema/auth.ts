// Better-Auth required tables: users, sessions, accounts, verification_tokens.
// Column shape follows Better-Auth's Drizzle adapter conventions; only `cnic` is a
// Knewtons-specific addition on the users row.
import { pgTable, text, timestamp, boolean } from "drizzle-orm/pg-core";
import { createId } from "@paralleldrive/cuid2";

export const users = pgTable("users", {
  id: text("id").primaryKey().$defaultFn(() => createId()),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  name: text("name").notNull(),
  image: text("image"),
  cnic: text("cnic"),
  isPlatformAdmin: boolean("is_platform_admin").notNull().default(false),
  // Discriminator. 'human' = a real Knewtons user (owners, branch admins,
  // staff). 'branch' = a service user auto-minted when an owner sets
  // login credentials for a branch — the branch signs in as this user
  // through the standard Better-Auth flow but the user is invisible to
  // the team UI. The tenant-context resolver synthesizes a virtual
  // membership for branch users with role='branch_admin' scoped to the
  // linked branch.
  kind: text("kind").notNull().default("human"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey().$defaultFn(() => createId()),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  token: text("token").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  // Impersonation metadata. Set when a platform admin "views as" a tenant; the
  // session row stays the same (admin's user remains signed in) but the tRPC
  // context and (app) shell honour these fields to scope data + show a banner.
  // `impersonationExpiresAt` lets us bound impersonation independently of the
  // session itself (the spec asks for 1 hour).
  impersonatedInstitutionId: text("impersonated_institution_id"),
  impersonationExpiresAt: timestamp("impersonation_expires_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const accounts = pgTable("accounts", {
  id: text("id").primaryKey().$defaultFn(() => createId()),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
  scope: text("scope"),
  idToken: text("id_token"),
  password: text("password"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const verificationTokens = pgTable("verification_tokens", {
  id: text("id").primaryKey().$defaultFn(() => createId()),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
