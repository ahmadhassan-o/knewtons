// Append-only audit log. Captures who-did-what across the institution.
// Fields are intentionally permissive (most are nullable) because the
// log is consumed by humans inspecting incidents — a missing branch or
// a renamed entity shouldn't break the record. user_email + user_role
// are *snapshots* so a later DELETE on the user row doesn't erase
// history.
import {
  pgTable,
  text,
  timestamp,
  index,
} from "drizzle-orm/pg-core";
import { createId } from "@paralleldrive/cuid2";
import { institutions } from "./institutions";
import { branches } from "./branches";
import { users } from "./auth";

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    institutionId: text("institution_id")
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    branchId: text("branch_id").references(() => branches.id, {
      onDelete: "set null",
    }),
    userId: text("user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    userEmail: text("user_email"),
    userRole: text("user_role"),
    action: text("action").notNull(),
    entityType: text("entity_type"),
    entityId: text("entity_id"),
    entityLabel: text("entity_label"),
    detailsJson: text("details_json"),
    ipAddress: text("ip_address"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("audit_logs_institution_created_idx").on(
      table.institutionId,
      table.createdAt.desc(),
    ),
    index("audit_logs_user_created_idx").on(
      table.userId,
      table.createdAt.desc(),
    ),
    index("audit_logs_entity_idx").on(table.entityType, table.entityId),
  ],
);

export type AuditLog = typeof auditLogs.$inferSelect;
export type NewAuditLog = typeof auditLogs.$inferInsert;
