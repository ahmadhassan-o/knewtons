// Sections router. Sections live under classes; the class router owns
// initial-section creation (so a class always has ≥1 section), this
// router owns ongoing CRUD on the sections themselves.
//
// All procedures are tenantProcedure. Mutations require manage_students
// (same matrix as the class router — branch admins manage their own
// branch's class structure). For non-owner callers we additionally
// enforce a branch-scope check so a branch admin in branch A can't
// mutate sections in branch B.
// Section / class lookups always join through branches to verify the
// row belongs to ctx.currentInstitution.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, asc, count, eq, ne } from "drizzle-orm";
import { router, tenantProcedure } from "../trpc";
import { branches } from "@/db/schema/branches";
import { classes, sections } from "@/db/schema/classes";
import { memberships } from "@/db/schema/memberships";
import { requirePermission, type Role } from "@/lib/permissions";

// Throw if the membership is branch-scoped (has a branchId) and that
// branch doesn't match the target. Owners + HR have branchId = null and
// pass through unconditionally. Mirrors the helper in class.ts.
function requireBranchScope(
  membershipBranchId: string | null,
  targetBranchId: string,
) {
  if (membershipBranchId && membershipBranchId !== targetBranchId) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "You can only manage sections in your own branch.",
    });
  }
}

async function getClassInTenant(
  database: typeof import("@/db").db,
  institutionId: string,
  classId: string,
) {
  const [row] = await database
    .select({ class: classes, branch: branches })
    .from(classes)
    .innerJoin(branches, eq(branches.id, classes.branchId))
    .where(and(eq(classes.id, classId), eq(branches.institutionId, institutionId)))
    .limit(1);
  return row ?? null;
}

async function getSectionInTenant(
  database: typeof import("@/db").db,
  institutionId: string,
  sectionId: string,
) {
  const [row] = await database
    .select({ section: sections, class: classes, branch: branches })
    .from(sections)
    .innerJoin(classes, eq(classes.id, sections.classId))
    .innerJoin(branches, eq(branches.id, classes.branchId))
    .where(
      and(eq(sections.id, sectionId), eq(branches.institutionId, institutionId)),
    )
    .limit(1);
  return row ?? null;
}

// Make sure the named class teacher is an active member of the same
// institution. They don't have to be assigned to the same branch — a
// teacher can hold an institution-wide membership.
async function ensureMemberInTenant(
  database: typeof import("@/db").db,
  institutionId: string,
  userId: string,
): Promise<void> {
  const [m] = await database
    .select({ id: memberships.id })
    .from(memberships)
    .where(
      and(
        eq(memberships.userId, userId),
        eq(memberships.institutionId, institutionId),
        eq(memberships.isActive, true),
      ),
    )
    .limit(1);
  if (!m) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Class teacher must be an active member of this institution.",
    });
  }
}

export const sectionRouter = router({
  listForClass: tenantProcedure
    .input(z.object({ classId: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      const cls = await getClassInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.classId,
      );
      if (!cls) throw new TRPCError({ code: "NOT_FOUND" });

      return ctx.db
        .select()
        .from(sections)
        .where(eq(sections.classId, input.classId))
        .orderBy(asc(sections.name));
    }),

  create: tenantProcedure
    .input(
      z.object({
        classId: z.string().min(1),
        name: z.string().trim().min(1).max(20),
        capacity: z.number().int().positive().max(2000).optional(),
        classTeacherId: z.string().min(1).nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");

      const cls = await getClassInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.classId,
      );
      if (!cls) throw new TRPCError({ code: "NOT_FOUND" });
      requireBranchScope(ctx.currentMembership.branchId, cls.class.branchId);

      // Per-class uniqueness guard mirrors the DB unique index, but
      // surfacing a friendly error beats letting Postgres return its raw
      // constraint message.
      const [conflict] = await ctx.db
        .select({ id: sections.id })
        .from(sections)
        .where(and(eq(sections.classId, input.classId), eq(sections.name, input.name)))
        .limit(1);
      if (conflict) {
        throw new TRPCError({
          code: "CONFLICT",
          message: `A section called "${input.name}" already exists in this class.`,
        });
      }

      if (input.classTeacherId) {
        await ensureMemberInTenant(
          ctx.db,
          ctx.currentInstitution.id,
          input.classTeacherId,
        );
      }

      const [created] = await ctx.db
        .insert(sections)
        .values({
          classId: input.classId,
          name: input.name,
          capacity: input.capacity ?? null,
          classTeacherId: input.classTeacherId ?? null,
        })
        .returning();
      return created;
    }),

  update: tenantProcedure
    .input(
      z.object({
        id: z.string().min(1),
        name: z.string().trim().min(1).max(20).optional(),
        capacity: z.number().int().positive().max(2000).nullable().optional(),
        classTeacherId: z.string().min(1).nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");

      const found = await getSectionInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });
      requireBranchScope(ctx.currentMembership.branchId, found.class.branchId);

      if (input.name && input.name !== found.section.name) {
        const [conflict] = await ctx.db
          .select({ id: sections.id })
          .from(sections)
          .where(
            and(
              eq(sections.classId, found.section.classId),
              eq(sections.name, input.name),
              ne(sections.id, found.section.id),
            ),
          )
          .limit(1);
        if (conflict) {
          throw new TRPCError({
            code: "CONFLICT",
            message: `A section called "${input.name}" already exists in this class.`,
          });
        }
      }

      if (input.classTeacherId) {
        await ensureMemberInTenant(
          ctx.db,
          ctx.currentInstitution.id,
          input.classTeacherId,
        );
      }

      const [updated] = await ctx.db
        .update(sections)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.capacity !== undefined ? { capacity: input.capacity } : {}),
          ...(input.classTeacherId !== undefined
            ? { classTeacherId: input.classTeacherId }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(sections.id, input.id))
        .returning();
      return updated;
    }),

  deactivate: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");

      const found = await getSectionInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });
      requireBranchScope(ctx.currentMembership.branchId, found.class.branchId);

      // A class needs ≥1 active section so attendance and rosters always
      // have somewhere to live. Refuse the last one.
      const [{ activeCount }] = await ctx.db
        .select({ activeCount: count() })
        .from(sections)
        .where(
          and(
            eq(sections.classId, found.section.classId),
            eq(sections.isActive, true),
          ),
        );
      if (Number(activeCount) <= 1) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "A class must have at least one active section.",
        });
      }

      const [updated] = await ctx.db
        .update(sections)
        .set({ isActive: false, updatedAt: new Date() })
        .where(eq(sections.id, input.id))
        .returning();
      return updated;
    }),

  activate: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");

      const found = await getSectionInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });
      requireBranchScope(ctx.currentMembership.branchId, found.class.branchId);

      const [updated] = await ctx.db
        .update(sections)
        .set({ isActive: true, updatedAt: new Date() })
        .where(eq(sections.id, input.id))
        .returning();
      return updated;
    }),
});
