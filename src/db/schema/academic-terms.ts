// Academic terms — a school's per-year segmentation (e.g. "1st Term",
// "Mid Term", "Final Term"). Pakistani schools typically run 2 or 3
// terms; the default seeder writes three on branch create. Class tests
// and formal exams both attach to a term so test rollups for exam
// result cards can pull the right scope.
//
// Soft delete via deleted_at, matching students / staff / class_tests.
import {
  pgTable,
  text,
  timestamp,
  boolean,
  integer,
  index,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { createId } from "@paralleldrive/cuid2";
import { branches } from "./branches";

export const academicTerms = pgTable(
  "academic_terms",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    branchId: text("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    displayOrder: integer("display_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("academic_terms_branch_order_idx")
      .on(table.branchId, table.displayOrder)
      .where(sql`deleted_at is null`),
  ],
);

export type AcademicTerm = typeof academicTerms.$inferSelect;
export type NewAcademicTerm = typeof academicTerms.$inferInsert;
