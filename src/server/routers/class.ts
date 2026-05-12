// Classes router. Drives /b/<branchId>/settings/classes (CRUD), the
// "Quick add presets" dialog (bulkCreate), and step 3 of the branch
// creation wizard.
//
// All procedures are tenantProcedure: a class belongs to a branch which
// belongs to an institution; we cross-check the branchId or classId
// against ctx.currentInstitution on every call so a request from one
// tenant can never touch another tenant's data even if the IDs leak.
//
// Mutations require manage_students — branch admins need to set up the
// class structure their student roster lives inside, and they don't hold
// manage_branches (which gates institution-wide branch CRUD).
// For non-owner callers we additionally enforce a branch-scope check so
// a branch admin in branch A can't mutate classes in branch B.
// Reads are open to any active membership — the page itself is gated at
// the route level.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq } from "drizzle-orm";
import { router, tenantProcedure } from "../trpc";
import { branches } from "@/db/schema/branches";
import { classes, sections } from "@/db/schema/classes";
import { academicYears } from "@/db/schema/academics";
import { requirePermission, type Role } from "@/lib/permissions";

const shiftSchema = z.enum(["morning", "evening", "all_day"]);

const sectionInputSchema = z.object({
  name: z.string().trim().min(1).max(20),
  capacity: z.number().int().positive().max(2000).optional(),
});

const classCreateInputSchema = z.object({
  name: z.string().trim().min(1).max(50),
  level: z.number().int().min(0).max(30).optional(),
  shift: shiftSchema.optional(),
  displayOrder: z.number().int().min(0).optional(),
  sections: z
    .array(sectionInputSchema)
    .min(1, "At least one section is required")
    .superRefine((arr, ctx) => {
      const seen = new Set<string>();
      arr.forEach((s, i) => {
        const key = s.name.trim().toLowerCase();
        if (seen.has(key)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Section names must be unique within a class",
            path: [i, "name"],
          });
        }
        seen.add(key);
      });
    }),
});

async function getBranchInTenant(
  database: typeof import("@/db").db,
  institutionId: string,
  branchId: string,
) {
  const [row] = await database
    .select()
    .from(branches)
    .where(and(eq(branches.id, branchId), eq(branches.institutionId, institutionId)))
    .limit(1);
  return row ?? null;
}

// Resolve the institution's current active academic year. We pick the
// most recently created active row — onboarding creates one, and tenants
// can roll into a new year without us auto-deactivating the prior; the
// most recent active wins.
async function getActiveAcademicYearId(
  database: typeof import("@/db").db,
  institutionId: string,
): Promise<string> {
  const [row] = await database
    .select({ id: academicYears.id })
    .from(academicYears)
    .where(
      and(
        eq(academicYears.institutionId, institutionId),
        eq(academicYears.isActive, true),
      ),
    )
    .orderBy(desc(academicYears.createdAt))
    .limit(1);
  if (!row) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message:
        "No active academic year. Configure one in onboarding before adding classes.",
    });
  }
  return row.id;
}

// Throw if the membership is branch-scoped (has a branchId) and that
// branch doesn't match the target. Owners + HR membership rows have
// branchId = null, so they pass through unconditionally.
function requireBranchScope(
  membershipBranchId: string | null,
  targetBranchId: string,
) {
  if (membershipBranchId && membershipBranchId !== targetBranchId) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "You can only manage classes in your own branch.",
    });
  }
}

async function getClassInTenant(
  database: typeof import("@/db").db,
  institutionId: string,
  classId: string,
) {
  const [row] = await database
    .select({
      class: classes,
      branch: branches,
    })
    .from(classes)
    .innerJoin(branches, eq(branches.id, classes.branchId))
    .where(and(eq(classes.id, classId), eq(branches.institutionId, institutionId)))
    .limit(1);
  return row ?? null;
}

export const classRouter = router({
  listForBranch: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        includeInactive: z.boolean().default(false),
      }),
    )
    .query(async ({ ctx, input }) => {
      const branch = await getBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      if (!branch) throw new TRPCError({ code: "NOT_FOUND" });

      // Tenants without a configured academic year see an empty list rather
      // than an error — the wizard / settings page handles the "no year"
      // case at the UI level (it shows a "complete onboarding" prompt).
      const [activeYear] = await ctx.db
        .select({ id: academicYears.id })
        .from(academicYears)
        .where(
          and(
            eq(academicYears.institutionId, ctx.currentInstitution.id),
            eq(academicYears.isActive, true),
          ),
        )
        .orderBy(desc(academicYears.createdAt))
        .limit(1);
      if (!activeYear) return [];

      const conditions = [
        eq(classes.branchId, input.branchId),
        eq(classes.academicYearId, activeYear.id),
      ];
      if (!input.includeInactive) {
        conditions.push(eq(classes.isActive, true));
      }

      const classRows = await ctx.db
        .select()
        .from(classes)
        .where(and(...conditions))
        .orderBy(asc(classes.displayOrder), asc(classes.level), asc(classes.name));

      if (classRows.length === 0) return [];

      const classIds = classRows.map((c) => c.id);
      const sectionRows = await ctx.db
        .select()
        .from(sections)
        .where(eq(sections.isActive, true));
      // Filter on the JS side so we don't have to use inArray with a
      // potentially large id list — the per-branch class count is small.
      const idSet = new Set(classIds);
      const filteredSections = sectionRows
        .filter((s) => idSet.has(s.classId))
        .sort((a, b) => a.name.localeCompare(b.name));

      const sectionsByClass = new Map<string, typeof filteredSections>();
      for (const s of filteredSections) {
        const arr = sectionsByClass.get(s.classId) ?? [];
        arr.push(s);
        sectionsByClass.set(s.classId, arr);
      }

      return classRows.map((c) => ({
        ...c,
        sections: sectionsByClass.get(c.id) ?? [],
      }));
    }),

  getById: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      const found = await getClassInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      const sectionRows = await ctx.db
        .select()
        .from(sections)
        .where(eq(sections.classId, input.id))
        .orderBy(asc(sections.name));

      return { ...found.class, sections: sectionRows };
    }),

  create: tenantProcedure
    .input(
      classCreateInputSchema.extend({
        branchId: z.string().min(1),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");
      requireBranchScope(ctx.currentMembership.branchId, input.branchId);

      const branch = await getBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      if (!branch) throw new TRPCError({ code: "NOT_FOUND" });

      const academicYearId = await getActiveAcademicYearId(
        ctx.db,
        ctx.currentInstitution.id,
      );

      const created = await ctx.db.transaction(async (tx) => {
        const [classRow] = await tx
          .insert(classes)
          .values({
            branchId: input.branchId,
            academicYearId,
            name: input.name,
            level: input.level ?? 0,
            shift: input.shift ?? "all_day",
            displayOrder: input.displayOrder ?? 0,
          })
          .returning();
        if (!classRow) {
          throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        }

        const sectionRows = await tx
          .insert(sections)
          .values(
            input.sections.map((s) => ({
              classId: classRow.id,
              name: s.name,
              capacity: s.capacity ?? null,
            })),
          )
          .returning();

        return { class: classRow, sections: sectionRows };
      });

      return created;
    }),

  update: tenantProcedure
    .input(
      z.object({
        id: z.string().min(1),
        name: z.string().trim().min(1).max(50).optional(),
        level: z.number().int().min(0).max(30).optional(),
        shift: shiftSchema.optional(),
        displayOrder: z.number().int().min(0).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");

      const found = await getClassInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });
      requireBranchScope(ctx.currentMembership.branchId, found.class.branchId);

      const [updated] = await ctx.db
        .update(classes)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.level !== undefined ? { level: input.level } : {}),
          ...(input.shift !== undefined ? { shift: input.shift } : {}),
          ...(input.displayOrder !== undefined
            ? { displayOrder: input.displayOrder }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(classes.id, input.id))
        .returning();
      return updated;
    }),

  deactivate: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");

      const found = await getClassInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });
      requireBranchScope(ctx.currentMembership.branchId, found.class.branchId);

      const [updated] = await ctx.db
        .update(classes)
        .set({ isActive: false, updatedAt: new Date() })
        .where(eq(classes.id, input.id))
        .returning();
      return updated;
    }),

  activate: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");

      const found = await getClassInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });
      requireBranchScope(ctx.currentMembership.branchId, found.class.branchId);

      const [updated] = await ctx.db
        .update(classes)
        .set({ isActive: true, updatedAt: new Date() })
        .where(eq(classes.id, input.id))
        .returning();
      return updated;
    }),

  bulkCreate: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        classes: z.array(classCreateInputSchema).min(1).max(50),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");
      requireBranchScope(ctx.currentMembership.branchId, input.branchId);

      const branch = await getBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      if (!branch) throw new TRPCError({ code: "NOT_FOUND" });

      const academicYearId = await getActiveAcademicYearId(
        ctx.db,
        ctx.currentInstitution.id,
      );

      // One transaction for the whole batch — partial creates would leave
      // the branch in a confusing state, especially when applied via a
      // preset.
      const created = await ctx.db.transaction(async (tx) => {
        const out: { id: string; name: string }[] = [];
        for (const c of input.classes) {
          const [classRow] = await tx
            .insert(classes)
            .values({
              branchId: input.branchId,
              academicYearId,
              name: c.name,
              level: c.level ?? 0,
              shift: c.shift ?? "all_day",
              displayOrder: c.displayOrder ?? 0,
            })
            .returning();
          if (!classRow) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

          await tx.insert(sections).values(
            c.sections.map((s) => ({
              classId: classRow.id,
              name: s.name,
              capacity: s.capacity ?? null,
            })),
          );

          out.push({ id: classRow.id, name: classRow.name });
        }
        return out;
      });

      return { created, count: created.length };
    }),
});
