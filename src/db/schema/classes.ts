// Classes (a.k.a. grades / years) and the sections under them. Branch-scoped:
// each branch owns its own list of classes per academic year, so head office
// can offer a different shift mix than a satellite campus without leaking
// data across the institution.
//
//   classes   — the row a fee structure / exam scheme keys off. `level` is a
//                 sortable integer (Nursery → 0, Class 1 → 1, …) so the UI
//                 can order classes naturally without parsing the name.
//   sections  — concrete sections under a class ("A", "B", "Blue"). The
//                 class teacher FKs to users — null until assigned.
import {
  pgTable,
  text,
  timestamp,
  boolean,
  integer,
  pgEnum,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createId } from "@paralleldrive/cuid2";
import { branches } from "./branches";
import { academicYears } from "./academics";
import { users } from "./auth";

export const classShiftEnum = pgEnum("class_shift", [
  "morning",
  "evening",
  "all_day",
]);

export const classes = pgTable(
  "classes",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    branchId: text("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "cascade" }),
    academicYearId: text("academic_year_id")
      .notNull()
      .references(() => academicYears.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    level: integer("level").notNull().default(0),
    shift: classShiftEnum("shift").notNull().default("all_day"),
    isActive: boolean("is_active").notNull().default(true),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("classes_branch_year_name_shift_uniq").on(
      table.branchId,
      table.academicYearId,
      table.name,
      table.shift,
    ),
  ],
);

export const sections = pgTable(
  "sections",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    classId: text("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    capacity: integer("capacity"),
    classTeacherId: text("class_teacher_id").references(() => users.id, {
      onDelete: "set null",
    }),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("sections_class_name_uniq").on(table.classId, table.name),
  ],
);

export type Class = typeof classes.$inferSelect;
export type NewClass = typeof classes.$inferInsert;
export type Section = typeof sections.$inferSelect;
export type NewSection = typeof sections.$inferInsert;
