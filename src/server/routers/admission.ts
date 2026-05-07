// Admission inquiries router. The funnel that feeds the People → Students
// table on conversion. Every inquiry belongs to a branch; the conversion
// procedure creates the student + guardian records in one transaction
// and back-references the inquiry so the funnel stays auditable.
//
// Reads require view_students; mutations require manage_students.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, desc, eq } from "drizzle-orm";
import { router, tenantProcedure } from "../trpc";
import { branches } from "@/db/schema/branches";
import { classes, sections } from "@/db/schema/classes";
import {
  admissionInquiries,
  guardians,
  students,
  studentGuardians,
  studentClasses,
} from "@/db/schema/people";
import { memberships } from "@/db/schema/memberships";
import { requirePermission, type Role } from "@/lib/permissions";
import { fireWelcomeTrigger } from "@/lib/welcome-trigger";
import {
  generateGRNumber,
  nextRollNumber,
  validateCNIC,
} from "@/lib/student-helpers";

const inquirySourceEnum = z.enum([
  "walk_in",
  "phone",
  "referral",
  "website",
  "social_media",
  "other",
]);
const inquiryStatusEnum = z.enum([
  "new",
  "contacted",
  "test_scheduled",
  "tested",
  "admitted",
  "rejected",
  "withdrew",
]);
const genderEnum = z.enum(["male", "female", "other"]);

const idLikeRe = /^\d{5}-\d{7}-\d$/;

async function getInquiryInTenant(
  database: typeof import("@/db").db,
  institutionId: string,
  inquiryId: string,
) {
  const [row] = await database
    .select({ inquiry: admissionInquiries, branch: branches })
    .from(admissionInquiries)
    .innerJoin(branches, eq(branches.id, admissionInquiries.branchId))
    .where(
      and(
        eq(admissionInquiries.id, inquiryId),
        eq(branches.institutionId, institutionId),
      ),
    )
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

export const admissionRouter = router({
  listInquiries: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        status: inquiryStatusEnum.optional(),
        assignedToMe: z.boolean().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_students");

      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );

      const conditions = [eq(admissionInquiries.branchId, input.branchId)];
      if (input.status) conditions.push(eq(admissionInquiries.status, input.status));
      if (input.assignedToMe)
        conditions.push(eq(admissionInquiries.assignedToUserId, ctx.user.id));

      return ctx.db
        .select()
        .from(admissionInquiries)
        .where(and(...conditions))
        .orderBy(desc(admissionInquiries.createdAt));
    }),

  createInquiry: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        studentFirstName: z.string().trim().min(1).max(80),
        studentLastName: z.string().trim().min(1).max(80),
        studentDateOfBirth: z.coerce.date().optional(),
        intendedClassId: z.string().min(1).optional(),
        parentName: z.string().trim().min(1).max(160),
        parentPhone: z.string().trim().min(5).max(40),
        parentEmail: z.string().email().optional(),
        parentCnic: z
          .string()
          .trim()
          .regex(idLikeRe, "Use the format XXXXX-XXXXXXX-X")
          .optional(),
        address: z.string().trim().max(500).optional(),
        previousSchool: z.string().trim().max(200).optional(),
        inquirySource: inquirySourceEnum.optional(),
        referredBy: z.string().trim().max(160).optional(),
        notes: z.string().trim().max(2000).optional(),
        nextFollowupDate: z.coerce.date().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");

      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );

      if (input.parentCnic && !validateCNIC(input.parentCnic)) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Parent CNIC must be in the format XXXXX-XXXXXXX-X.",
        });
      }

      const [created] = await ctx.db
        .insert(admissionInquiries)
        .values({
          branchId: input.branchId,
          studentFirstName: input.studentFirstName,
          studentLastName: input.studentLastName,
          studentDateOfBirth:
            input.studentDateOfBirth?.toISOString().slice(0, 10) ?? null,
          intendedClassId: input.intendedClassId ?? null,
          parentName: input.parentName,
          parentPhone: input.parentPhone,
          parentEmail: input.parentEmail ?? null,
          parentCnic: input.parentCnic ?? null,
          address: input.address ?? null,
          previousSchool: input.previousSchool ?? null,
          inquirySource: input.inquirySource ?? "walk_in",
          referredBy: input.referredBy ?? null,
          notes: input.notes ?? null,
          nextFollowupDate:
            input.nextFollowupDate?.toISOString().slice(0, 10) ?? null,
        })
        .returning();
      return created;
    }),

  updateInquiry: tenantProcedure
    .input(
      z.object({
        id: z.string().min(1),
        studentFirstName: z.string().trim().min(1).max(80).optional(),
        studentLastName: z.string().trim().min(1).max(80).optional(),
        studentDateOfBirth: z.coerce.date().nullable().optional(),
        intendedClassId: z.string().min(1).nullable().optional(),
        parentName: z.string().trim().min(1).max(160).optional(),
        parentPhone: z.string().trim().min(5).max(40).optional(),
        parentEmail: z.string().email().nullable().optional(),
        parentCnic: z
          .string()
          .trim()
          .regex(idLikeRe, "Use the format XXXXX-XXXXXXX-X")
          .nullable()
          .optional(),
        address: z.string().trim().max(500).nullable().optional(),
        previousSchool: z.string().trim().max(200).nullable().optional(),
        inquirySource: inquirySourceEnum.optional(),
        referredBy: z.string().trim().max(160).nullable().optional(),
        notes: z.string().trim().max(2000).nullable().optional(),
        status: inquiryStatusEnum.optional(),
        nextFollowupDate: z.coerce.date().nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");

      const found = await getInquiryInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      const dob =
        input.studentDateOfBirth === undefined
          ? undefined
          : input.studentDateOfBirth === null
            ? null
            : input.studentDateOfBirth.toISOString().slice(0, 10);
      const followup =
        input.nextFollowupDate === undefined
          ? undefined
          : input.nextFollowupDate === null
            ? null
            : input.nextFollowupDate.toISOString().slice(0, 10);

      const [updated] = await ctx.db
        .update(admissionInquiries)
        .set({
          ...(input.studentFirstName !== undefined
            ? { studentFirstName: input.studentFirstName }
            : {}),
          ...(input.studentLastName !== undefined
            ? { studentLastName: input.studentLastName }
            : {}),
          ...(dob !== undefined ? { studentDateOfBirth: dob } : {}),
          ...(input.intendedClassId !== undefined
            ? { intendedClassId: input.intendedClassId }
            : {}),
          ...(input.parentName !== undefined ? { parentName: input.parentName } : {}),
          ...(input.parentPhone !== undefined
            ? { parentPhone: input.parentPhone }
            : {}),
          ...(input.parentEmail !== undefined
            ? { parentEmail: input.parentEmail }
            : {}),
          ...(input.parentCnic !== undefined ? { parentCnic: input.parentCnic } : {}),
          ...(input.address !== undefined ? { address: input.address } : {}),
          ...(input.previousSchool !== undefined
            ? { previousSchool: input.previousSchool }
            : {}),
          ...(input.inquirySource !== undefined
            ? { inquirySource: input.inquirySource }
            : {}),
          ...(input.referredBy !== undefined ? { referredBy: input.referredBy } : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
          ...(input.status !== undefined ? { status: input.status } : {}),
          ...(followup !== undefined ? { nextFollowupDate: followup } : {}),
          updatedAt: new Date(),
        })
        .where(eq(admissionInquiries.id, input.id))
        .returning();
      return updated;
    }),

  assignInquiry: tenantProcedure
    .input(
      z.object({
        id: z.string().min(1),
        userId: z.string().min(1),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");

      const found = await getInquiryInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      // Assignee must be an active member of this institution.
      const [member] = await ctx.db
        .select({ id: memberships.id })
        .from(memberships)
        .where(
          and(
            eq(memberships.userId, input.userId),
            eq(memberships.institutionId, ctx.currentInstitution.id),
            eq(memberships.isActive, true),
          ),
        )
        .limit(1);
      if (!member) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Assignee must be an active member of this institution.",
        });
      }

      const [updated] = await ctx.db
        .update(admissionInquiries)
        .set({ assignedToUserId: input.userId, updatedAt: new Date() })
        .where(eq(admissionInquiries.id, input.id))
        .returning();
      return updated;
    }),

  convertToStudent: tenantProcedure
    .input(
      z.object({
        inquiryId: z.string().min(1),
        classId: z.string().min(1),
        sectionId: z.string().min(1),
        admissionDate: z.coerce.date(),
        // Optional overrides — sometimes the inquiry was vague and the
        // admission form fills in what's missing.
        studentFirstName: z.string().trim().min(1).max(80).optional(),
        studentLastName: z.string().trim().min(1).max(80).optional(),
        dateOfBirth: z.coerce.date().optional(),
        gender: genderEnum,
        bForm: z
          .string()
          .trim()
          .regex(idLikeRe, "Use the format XXXXX-XXXXXXX-X")
          .optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");

      const found = await getInquiryInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.inquiryId,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });
      if (found.inquiry.status === "admitted" && found.inquiry.convertedToStudentId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Inquiry has already been converted.",
        });
      }

      // Section must belong to the named class, which must belong to the
      // inquiry's branch.
      const [pair] = await ctx.db
        .select({ class: classes, section: sections })
        .from(sections)
        .innerJoin(classes, eq(classes.id, sections.classId))
        .where(
          and(
            eq(sections.id, input.sectionId),
            eq(classes.id, input.classId),
            eq(classes.branchId, found.inquiry.branchId),
          ),
        )
        .limit(1);
      if (!pair) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Section does not belong to the named class in this branch.",
        });
      }

      const dobInput =
        input.dateOfBirth ??
        (found.inquiry.studentDateOfBirth
          ? new Date(found.inquiry.studentDateOfBirth)
          : null);
      if (!dobInput) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Date of birth is required to convert an inquiry.",
        });
      }

      const result = await ctx.db.transaction(async (tx) => {
        const grNumber = await generateGRNumber(tx, ctx.currentInstitution.id);
        const roll = await nextRollNumber(tx, input.sectionId);

        // 1. Student
        const [studentRow] = await tx
          .insert(students)
          .values({
            branchId: found.inquiry.branchId,
            grNumber,
            bForm: input.bForm ?? null,
            firstName: input.studentFirstName ?? found.inquiry.studentFirstName,
            lastName: input.studentLastName ?? found.inquiry.studentLastName,
            dateOfBirth: dobInput.toISOString().slice(0, 10),
            gender: input.gender,
            address: found.inquiry.address ?? null,
            currentClassId: input.classId,
            currentSectionId: input.sectionId,
            rollNumber: roll,
            admissionDate: input.admissionDate.toISOString().slice(0, 10),
            previousSchool: found.inquiry.previousSchool ?? null,
          })
          .returning();
        if (!studentRow) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

        // 2. Guardian — find by parent CNIC if supplied, else create a
        // bare record from the inquiry contact.
        let guardianId: string | null = null;
        if (found.inquiry.parentCnic) {
          const [existing] = await tx
            .select({ id: guardians.id })
            .from(guardians)
            .where(
              and(
                eq(guardians.institutionId, ctx.currentInstitution.id),
                eq(guardians.cnic, found.inquiry.parentCnic),
              ),
            )
            .limit(1);
          if (existing) guardianId = existing.id;
        }
        if (!guardianId) {
          const [first, ...rest] = found.inquiry.parentName.trim().split(/\s+/);
          const [created] = await tx
            .insert(guardians)
            .values({
              institutionId: ctx.currentInstitution.id,
              cnic: found.inquiry.parentCnic ?? null,
              firstName: first ?? found.inquiry.parentName,
              lastName: rest.join(" ") || "—",
              relationship: "guardian",
              phonePrimary: found.inquiry.parentPhone,
              email: found.inquiry.parentEmail ?? null,
              address: found.inquiry.address ?? null,
              isPrimaryContact: true,
            })
            .returning();
          if (!created) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
          guardianId = created.id;
        }

        // 3. Link
        await tx.insert(studentGuardians).values({
          studentId: studentRow.id,
          guardianId,
          relationshipToStudent: "guardian",
          canPickup: true,
        });

        // 4. Class history
        await tx.insert(studentClasses).values({
          studentId: studentRow.id,
          academicYearId: pair.class.academicYearId,
          classId: input.classId,
          sectionId: input.sectionId,
          rollNumber: roll,
          admissionStatusAtYear: "enrolled",
        });

        // 5. Update inquiry
        await tx
          .update(admissionInquiries)
          .set({
            status: "admitted",
            convertedToStudentId: studentRow.id,
            updatedAt: new Date(),
          })
          .where(eq(admissionInquiries.id, input.inquiryId));

        return { student: studentRow };
      });

      void fireWelcomeTrigger({
        db: ctx.db,
        institutionId: ctx.currentInstitution.id,
        branchId: result.student.branchId,
        studentId: result.student.id,
      });

      return result;
    }),

  rejectInquiry: tenantProcedure
    .input(
      z.object({
        id: z.string().min(1),
        reason: z.string().trim().min(1).max(500),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");

      const found = await getInquiryInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      const [updated] = await ctx.db
        .update(admissionInquiries)
        .set({
          status: "rejected",
          notes: found.inquiry.notes
            ? `${found.inquiry.notes}\n[Rejected] ${input.reason}`
            : `[Rejected] ${input.reason}`,
          updatedAt: new Date(),
        })
        .where(eq(admissionInquiries.id, input.id))
        .returning();
      return updated;
    }),
});
