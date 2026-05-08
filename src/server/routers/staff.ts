// Staff router. Staff are institution-scoped (they can transfer between
// branches without losing their record). When a teacher / class teacher
// needs to log in, the create procedure mints a Better-Auth user record
// alongside the staff row — same pattern as team.invite. Non-login staff
// (janitors, drivers) keep user_id = null.
//
// Reads require view_students (the people module is gated by the same
// pillar) and mutations require manage_team since staff are team
// members; HR holds manage_team in the matrix.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, asc, eq, ilike, isNull, or, sql } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { customAlphabet } from "nanoid";
import { router, tenantProcedure } from "../trpc";
import { branches } from "@/db/schema/branches";
import { staff } from "@/db/schema/people";
import { users, accounts } from "@/db/schema/auth";
import { memberships } from "@/db/schema/memberships";
import { requirePermission, type Role } from "@/lib/permissions";
import { generateStaffIdNumber } from "@/lib/staff-helpers";
import { logAction } from "@/lib/audit";

export const staffNotDeleted = isNull(staff.deletedAt);

const generatePassword = customAlphabet("ABCDEFGHJKLMNPQRSTUVWXYZ23456789", 16);

const genderEnum = z.enum(["male", "female", "other"]);
const employmentStatusEnum = z.enum([
  "active",
  "on_leave",
  "resigned",
  "terminated",
]);

const idLikeRe = /^\d{5}-\d{7}-\d$/;

async function getStaffInTenant(
  database: typeof import("@/db").db,
  institutionId: string,
  staffId: string,
  options: { includeDeleted?: boolean } = {},
) {
  const conditions = [
    eq(staff.id, staffId),
    eq(staff.institutionId, institutionId),
  ];
  if (!options.includeDeleted) conditions.push(staffNotDeleted);
  const [row] = await database
    .select()
    .from(staff)
    .where(and(...conditions))
    .limit(1);
  return row ?? null;
}

async function ensureBranchInTenant(
  database: typeof import("@/db").db,
  institutionId: string,
  branchId: string,
): Promise<void> {
  const [row] = await database
    .select({ id: branches.id })
    .from(branches)
    .where(
      and(eq(branches.id, branchId), eq(branches.institutionId, institutionId)),
    )
    .limit(1);
  if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "Branch not found." });
}

export const staffRouter = router({
  list: tenantProcedure
    .input(
      z
        .object({
          branchId: z.string().min(1).optional(),
          isTeaching: z.boolean().optional(),
          employmentStatus: employmentStatusEnum.optional(),
          search: z.string().trim().min(1).max(100).optional(),
          // Phase J: soft-delete-aware. Default false hides archived
          // staff. deletedOnly=true is for the archive page.
          includeDeleted: z.boolean().default(false),
          deletedOnly: z.boolean().default(false),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_students");

      const conditions = [eq(staff.institutionId, ctx.currentInstitution.id)];
      if (input?.deletedOnly) {
        conditions.push(sql`${staff.deletedAt} is not null`);
      } else if (!input?.includeDeleted) {
        conditions.push(staffNotDeleted);
      }
      if (input?.branchId) conditions.push(eq(staff.branchId, input.branchId));
      if (input?.isTeaching !== undefined)
        conditions.push(eq(staff.isTeaching, input.isTeaching));
      if (input?.employmentStatus)
        conditions.push(eq(staff.employmentStatus, input.employmentStatus));
      if (input?.search) {
        const term = `%${input.search}%`;
        const cond = or(
          ilike(staff.firstName, term),
          ilike(staff.lastName, term),
          ilike(staff.staffIdNumber, term),
          ilike(staff.designation, term),
        );
        if (cond) conditions.push(cond);
      }

      return ctx.db
        .select({
          staff,
          branch: { id: branches.id, name: branches.name, code: branches.code },
        })
        .from(staff)
        .leftJoin(branches, eq(branches.id, staff.branchId))
        .where(and(...conditions))
        .orderBy(asc(staff.firstName), asc(staff.lastName));
    }),

  getById: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_students");

      const found = await getStaffInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });
      return found;
    }),

  create: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        firstName: z.string().trim().min(1).max(80),
        lastName: z.string().trim().min(1).max(80),
        designation: z.string().trim().min(1).max(80),
        joiningDate: z.coerce.date(),
        phone: z.string().trim().min(5).max(40),
        isTeaching: z.boolean().optional(),
        gender: genderEnum.optional(),
        dateOfBirth: z.coerce.date().optional(),
        cnic: z
          .string()
          .trim()
          .regex(idLikeRe, "Use the format XXXXX-XXXXXXX-X")
          .optional(),
        email: z.string().email().optional(),
        address: z.string().trim().max(500).optional(),
        qualifications: z.string().trim().max(2000).optional(),
        salary: z.number().nonnegative().max(99_999_999).optional(),
        bankAccount: z.string().trim().max(60).optional(),
        department: z.string().trim().max(80).optional(),
        photoUrl: z.string().trim().max(500).optional(),
        emergencyContact: z.string().trim().max(200).optional(),
        // When true, mints a user account so the staff member can log
        // in. Falls back to false (no login) if no email is supplied.
        createLoginAccount: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_team");

      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );

      const wantsLogin = (input.createLoginAccount ?? false) && !!input.email;
      const tempPassword = wantsLogin ? generatePassword() : null;
      const hash = tempPassword ? await hashPassword(tempPassword) : null;

      const result = await ctx.db.transaction(async (tx) => {
        let userId: string | null = null;
        if (wantsLogin && input.email) {
          const email = input.email.trim().toLowerCase();
          const [existingUser] = await tx
            .select()
            .from(users)
            .where(eq(users.email, email))
            .limit(1);
          if (existingUser) {
            userId = existingUser.id;
          } else {
            const [createdUser] = await tx
              .insert(users)
              .values({
                email,
                name: `${input.firstName} ${input.lastName}`.trim(),
                emailVerified: false,
              })
              .returning();
            if (!createdUser) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
            userId = createdUser.id;
            if (hash) {
              await tx.insert(accounts).values({
                userId,
                accountId: userId,
                providerId: "credential",
                password: hash,
              });
            }
          }
        }

        const staffIdNumber = await generateStaffIdNumber(
          tx,
          ctx.currentInstitution.id,
        );

        const [staffRow] = await tx
          .insert(staff)
          .values({
            institutionId: ctx.currentInstitution.id,
            branchId: input.branchId,
            userId,
            staffIdNumber,
            cnic: input.cnic ?? null,
            firstName: input.firstName,
            lastName: input.lastName,
            dateOfBirth: input.dateOfBirth?.toISOString().slice(0, 10) ?? null,
            gender: input.gender ?? null,
            phonePrimary: input.phone,
            email: input.email ?? null,
            address: input.address ?? null,
            photoUrl: input.photoUrl ?? null,
            designation: input.designation,
            department: input.department ?? null,
            isTeaching: input.isTeaching ?? true,
            qualifications: input.qualifications ?? null,
            joiningDate: input.joiningDate.toISOString().slice(0, 10),
            employmentStatus: "active",
            salary: input.salary !== undefined ? input.salary.toFixed(2) : null,
            bankAccount: input.bankAccount ?? null,
            emergencyContact: input.emergencyContact ?? null,
          })
          .returning();
        if (!staffRow) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

        return { staff: staffRow, tempPassword };
      });

      await logAction({
        ctx,
        action: "staff.created",
        entityType: "staff",
        entityId: result.staff.id,
        entityLabel: `${result.staff.firstName} ${result.staff.lastName}`,
        branchId: result.staff.branchId,
      });

      return result;
    }),

  update: tenantProcedure
    .input(
      z.object({
        id: z.string().min(1),
        firstName: z.string().trim().min(1).max(80).optional(),
        lastName: z.string().trim().min(1).max(80).optional(),
        designation: z.string().trim().min(1).max(80).optional(),
        phone: z.string().trim().min(5).max(40).optional(),
        isTeaching: z.boolean().optional(),
        gender: genderEnum.nullable().optional(),
        dateOfBirth: z.coerce.date().nullable().optional(),
        cnic: z
          .string()
          .trim()
          .regex(idLikeRe, "Use the format XXXXX-XXXXXXX-X")
          .nullable()
          .optional(),
        email: z.string().email().nullable().optional(),
        address: z.string().trim().max(500).nullable().optional(),
        qualifications: z.string().trim().max(2000).nullable().optional(),
        salary: z.number().nonnegative().max(99_999_999).nullable().optional(),
        bankAccount: z.string().trim().max(60).nullable().optional(),
        department: z.string().trim().max(80).nullable().optional(),
        photoUrl: z.string().trim().max(500).nullable().optional(),
        emergencyContact: z.string().trim().max(200).nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_team");

      const found = await getStaffInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      const dob =
        input.dateOfBirth === undefined
          ? undefined
          : input.dateOfBirth === null
            ? null
            : input.dateOfBirth.toISOString().slice(0, 10);

      const salary =
        input.salary === undefined
          ? undefined
          : input.salary === null
            ? null
            : input.salary.toFixed(2);

      const [updated] = await ctx.db
        .update(staff)
        .set({
          ...(input.firstName !== undefined ? { firstName: input.firstName } : {}),
          ...(input.lastName !== undefined ? { lastName: input.lastName } : {}),
          ...(input.designation !== undefined
            ? { designation: input.designation }
            : {}),
          ...(input.phone !== undefined ? { phonePrimary: input.phone } : {}),
          ...(input.isTeaching !== undefined
            ? { isTeaching: input.isTeaching }
            : {}),
          ...(input.gender !== undefined ? { gender: input.gender } : {}),
          ...(dob !== undefined ? { dateOfBirth: dob } : {}),
          ...(input.cnic !== undefined ? { cnic: input.cnic } : {}),
          ...(input.email !== undefined ? { email: input.email } : {}),
          ...(input.address !== undefined ? { address: input.address } : {}),
          ...(input.qualifications !== undefined
            ? { qualifications: input.qualifications }
            : {}),
          ...(salary !== undefined ? { salary } : {}),
          ...(input.bankAccount !== undefined
            ? { bankAccount: input.bankAccount }
            : {}),
          ...(input.department !== undefined
            ? { department: input.department }
            : {}),
          ...(input.photoUrl !== undefined ? { photoUrl: input.photoUrl } : {}),
          ...(input.emergencyContact !== undefined
            ? { emergencyContact: input.emergencyContact }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(staff.id, input.id))
        .returning();
      if (updated) {
        await logAction({
          ctx,
          action: "staff.updated",
          entityType: "staff",
          entityId: updated.id,
          entityLabel: `${updated.firstName} ${updated.lastName}`,
          branchId: updated.branchId,
        });
      }
      return updated;
    }),

  transferBranch: tenantProcedure
    .input(
      z.object({
        id: z.string().min(1),
        newBranchId: z.string().min(1),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_team");

      const found = await getStaffInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.newBranchId,
      );

      const [updated] = await ctx.db
        .update(staff)
        .set({ branchId: input.newBranchId, updatedAt: new Date() })
        .where(eq(staff.id, input.id))
        .returning();
      return updated;
    }),

  changeStatus: tenantProcedure
    .input(
      z.object({
        id: z.string().min(1),
        status: employmentStatusEnum,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_team");

      const found = await getStaffInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      const result = await ctx.db.transaction(async (tx) => {
        const [updated] = await tx
          .update(staff)
          .set({ employmentStatus: input.status, updatedAt: new Date() })
          .where(eq(staff.id, input.id))
          .returning();

        // Resigned / terminated staff lose institution access. We
        // deactivate every membership for the linked user inside this
        // institution; their user account itself stays intact in case
        // they hold roles elsewhere.
        if (
          (input.status === "resigned" || input.status === "terminated") &&
          found.userId
        ) {
          await tx
            .update(memberships)
            .set({ isActive: false })
            .where(
              and(
                eq(memberships.userId, found.userId),
                eq(memberships.institutionId, ctx.currentInstitution.id),
              ),
            );
        }
        return updated;
      });

      if (result) {
        await logAction({
          ctx,
          action: "staff.status_changed",
          entityType: "staff",
          entityId: result.id,
          entityLabel: `${result.firstName} ${result.lastName}`,
          branchId: result.branchId,
          details: {
            oldStatus: found.employmentStatus,
            newStatus: input.status,
          },
        });
      }
      return result;
    }),

  // Phase J — soft delete. Mirrors student.softDelete. We also
  // deactivate every membership for the linked user inside this
  // institution (same as staff.changeStatus → resigned/terminated)
  // so a deleted staff member can no longer sign in.
  softDelete: tenantProcedure
    .input(
      z.object({
        staffId: z.string().min(1),
        reason: z.string().trim().max(500).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_team");

      const found = await getStaffInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.staffId,
        { includeDeleted: true },
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });
      if (found.deletedAt) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Staff member is already archived.",
        });
      }
      if (
        ctx.currentMembership.branchId &&
        ctx.currentMembership.branchId !== found.branchId &&
        ctx.currentMembership.role !== "owner"
      ) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "You can only archive staff in your own branch.",
        });
      }

      const updated = await ctx.db.transaction(async (tx) => {
        const [row] = await tx
          .update(staff)
          .set({
            deletedAt: new Date(),
            deletedByUserId: ctx.user.id,
            deleteReason: input.reason ?? null,
            updatedAt: new Date(),
          })
          .where(eq(staff.id, input.staffId))
          .returning();

        if (found.userId) {
          await tx
            .update(memberships)
            .set({ isActive: false })
            .where(
              and(
                eq(memberships.userId, found.userId),
                eq(memberships.institutionId, ctx.currentInstitution.id),
              ),
            );
        }

        return row;
      });

      await logAction({
        ctx,
        action: "staff.deleted",
        entityType: "staff",
        entityId: found.id,
        entityLabel: `${found.firstName} ${found.lastName}`,
        branchId: found.branchId,
        details: {
          staffIdNumber: found.staffIdNumber,
          reason: input.reason ?? null,
        },
      });

      return updated;
    }),

  restore: tenantProcedure
    .input(z.object({ staffId: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_team");

      const found = await getStaffInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.staffId,
        { includeDeleted: true },
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });
      if (!found.deletedAt) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Staff member is not archived.",
        });
      }
      if (
        ctx.currentMembership.branchId &&
        ctx.currentMembership.branchId !== found.branchId &&
        ctx.currentMembership.role !== "owner"
      ) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "You can only restore staff in your own branch.",
        });
      }

      const updated = await ctx.db.transaction(async (tx) => {
        const [row] = await tx
          .update(staff)
          .set({
            deletedAt: null,
            deletedByUserId: null,
            deleteReason: null,
            updatedAt: new Date(),
          })
          .where(eq(staff.id, input.staffId))
          .returning();

        // Re-activate memberships for the linked user — only the ones
        // we likely deactivated on softDelete (and only if the staff
        // member's employment status is active).
        if (found.userId && found.employmentStatus === "active") {
          await tx
            .update(memberships)
            .set({ isActive: true })
            .where(
              and(
                eq(memberships.userId, found.userId),
                eq(memberships.institutionId, ctx.currentInstitution.id),
              ),
            );
        }

        return row;
      });

      await logAction({
        ctx,
        action: "staff.restored",
        entityType: "staff",
        entityId: found.id,
        entityLabel: `${found.firstName} ${found.lastName}`,
        branchId: found.branchId,
        details: { staffIdNumber: found.staffIdNumber },
      });

      return updated;
    }),
});
