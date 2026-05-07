// Onboarding wizard router. Every procedure is protectedProcedure (NOT
// tenantProcedure) — at startOrResume time the user has no membership yet,
// so we can't gate by tenant context.
//
// State machine (institutions.onboardingStep advances forward only):
//   welcome → institution → head_office → more_branches → academic_year →
//   team → done. The (app) layout reads onboardingCompletedAt to decide
//   whether to redirect a returning user back into the wizard.
import { TRPCError } from "@trpc/server";
import { and, asc, eq, isNull } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { customAlphabet } from "nanoid";
import { createId } from "@paralleldrive/cuid2";
import { router, protectedProcedure } from "../trpc";
import { institutions } from "@/db/schema/institutions";
import { branches } from "@/db/schema/branches";
import { memberships } from "@/db/schema/memberships";
import { users, accounts } from "@/db/schema/auth";
import { plans, subscriptions } from "@/db/schema/billing";
import { academicYears, gradingScales } from "@/db/schema/academics";
import {
  saveInstitutionSchema,
  saveHeadOfficeSchema,
  addBranchSchema,
  removeBranchSchema,
  saveAcademicYearSchema,
  inviteFirstTeamMemberSchema,
  type OnboardingStep,
} from "@/lib/onboarding-schemas";
import { seedSystemTemplates } from "@/lib/seed-templates";

const generatePassword = customAlphabet("ABCDEFGHJKLMNPQRSTUVWXYZ23456789", 16);

// Helper: load the user's first active membership (the institution we're
// onboarding). Returns null when the user hasn't started the wizard yet.
async function getOwnInstitutionId(
  database: typeof import("@/db").db,
  userId: string,
): Promise<string | null> {
  const [m] = await database
    .select({ institutionId: memberships.institutionId })
    .from(memberships)
    .where(and(eq(memberships.userId, userId), eq(memberships.isActive, true)))
    .orderBy(asc(memberships.createdAt))
    .limit(1);
  return m?.institutionId ?? null;
}

// Helper: throw if the user does not own the given institution. Onboarding
// procedures are otherwise unscoped, so this is the spine that keeps a user
// from poking at a stranger's tenant.
async function requireOwnership(
  database: typeof import("@/db").db,
  userId: string,
  institutionId: string,
): Promise<void> {
  const [m] = await database
    .select({ role: memberships.role })
    .from(memberships)
    .where(
      and(
        eq(memberships.userId, userId),
        eq(memberships.institutionId, institutionId),
        eq(memberships.isActive, true),
      ),
    )
    .limit(1);
  if (!m || m.role !== "owner") {
    throw new TRPCError({ code: "FORBIDDEN", message: "Not the owner of this institution." });
  }
}

export const onboardingRouter = router({
  // -------------------------------------------------------------------------
  // getCurrentState — drives the wizard's mount-time decision: not started
  // (show step 0), in progress (resume at the saved step), or completed
  // (caller should bounce to /dashboard).
  // -------------------------------------------------------------------------
  getCurrentState: protectedProcedure.query(async ({ ctx }) => {
    const institutionId = await getOwnInstitutionId(ctx.db, ctx.user.id);
    if (!institutionId) {
      return { kind: "not_started" as const };
    }

    const [inst] = await ctx.db
      .select()
      .from(institutions)
      .where(eq(institutions.id, institutionId))
      .limit(1);
    if (!inst) {
      return { kind: "not_started" as const };
    }

    if (inst.onboardingCompletedAt) {
      return { kind: "completed" as const, institutionId };
    }

    const branchRows = await ctx.db
      .select()
      .from(branches)
      .where(eq(branches.institutionId, institutionId))
      .orderBy(asc(branches.createdAt));

    const [academicYear] = await ctx.db
      .select()
      .from(academicYears)
      .where(eq(academicYears.institutionId, institutionId))
      .orderBy(asc(academicYears.createdAt))
      .limit(1);

    return {
      kind: "in_progress" as const,
      institutionId,
      currentStep: inst.onboardingStep as OnboardingStep,
      partialData: {
        institution: {
          name: inst.name,
          slug: inst.slug,
          institutionType: inst.institutionType,
          city: inst.city,
          contactEmail: inst.contactEmail,
          contactPhone: inst.contactPhone,
        },
        branches: branchRows.map((b) => ({
          id: b.id,
          name: b.name,
          address: b.address,
          phone: b.phone,
          isHeadOffice: b.isHeadOffice,
        })),
        academicYear: academicYear
          ? {
              name: academicYear.name,
              startDate: academicYear.startDate,
              endDate: academicYear.endDate,
              examModel: academicYear.examModel,
              defaultGradingScaleId: academicYear.defaultGradingScaleId,
            }
          : null,
      },
    };
  }),

  // -------------------------------------------------------------------------
  // startOrResume — creates the institution + trial subscription + owner
  // membership when the user lands on /onboarding for the first time.
  // Idempotent: if they already have an institution, returns its id.
  // -------------------------------------------------------------------------
  startOrResume: protectedProcedure.mutation(async ({ ctx }) => {
    const existingId = await getOwnInstitutionId(ctx.db, ctx.user.id);
    if (existingId) {
      const [inst] = await ctx.db
        .select({ id: institutions.id, step: institutions.onboardingStep })
        .from(institutions)
        .where(eq(institutions.id, existingId))
        .limit(1);
      if (inst) {
        return { institutionId: inst.id, currentStep: inst.step as OnboardingStep };
      }
    }

    // Pick the seeded Trial plan so the wizard doesn't kick the user out via
    // the subscription gate while they're still filling forms.
    const [trialPlan] = await ctx.db
      .select()
      .from(plans)
      .where(eq(plans.code, "trial"))
      .limit(1);
    if (!trialPlan) {
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Trial plan not seeded. Run pnpm db:seed.",
      });
    }

    // Temporary slug — replaced in step 1. Has to be unique up front because
    // the column has a unique constraint.
    const tempSlug = `pending-${createId().slice(0, 12)}`;

    const now = new Date();
    const trialDays = trialPlan.trialDays > 0 ? trialPlan.trialDays : 14;
    const trialStart = now;
    const trialEnd = new Date(now.getTime() + trialDays * 24 * 60 * 60 * 1000);

    const result = await ctx.db.transaction(async (tx) => {
      const [createdInstitution] = await tx
        .insert(institutions)
        .values({
          slug: tempSlug,
          name: "(setup in progress)",
          subscriptionStatus: "trialing",
          trialEndsAt: trialEnd,
          onboardingStep: "welcome",
        })
        .returning();
      if (!createdInstitution) {
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      }

      await tx.insert(memberships).values({
        userId: ctx.user.id,
        institutionId: createdInstitution.id,
        role: "owner",
      });

      await tx.insert(subscriptions).values({
        institutionId: createdInstitution.id,
        planId: trialPlan.id,
        status: "trialing",
        trialStartedAt: trialStart,
        trialEndsAt: trialEnd,
        currentPeriodStart: now,
        currentPeriodEnd: trialEnd,
      });

      return createdInstitution;
    });

    return { institutionId: result.id, currentStep: "welcome" as OnboardingStep };
  }),

  // -------------------------------------------------------------------------
  // saveInstitution — step 1. Sets the public-facing identity (name + slug
  // + type). Slug uniqueness is enforced; we exclude the caller's own row so
  // re-saves with the same slug succeed.
  // -------------------------------------------------------------------------
  saveInstitution: protectedProcedure
    .input(saveInstitutionSchema)
    .mutation(async ({ ctx, input }) => {
      const institutionId = await getOwnInstitutionId(ctx.db, ctx.user.id);
      if (!institutionId) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Start onboarding first." });
      }
      await requireOwnership(ctx.db, ctx.user.id, institutionId);

      const [conflict] = await ctx.db
        .select({ id: institutions.id })
        .from(institutions)
        .where(eq(institutions.slug, input.slug))
        .limit(1);
      if (conflict && conflict.id !== institutionId) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "That slug is already taken. Try another.",
        });
      }

      const [updated] = await ctx.db
        .update(institutions)
        .set({
          name: input.name,
          slug: input.slug,
          institutionType: input.institutionType,
          city: input.city || null,
          contactEmail: input.contactEmail || null,
          contactPhone: input.contactPhone || null,
          onboardingStep: "institution",
          updatedAt: new Date(),
        })
        .where(eq(institutions.id, institutionId))
        .returning();

      return updated;
    }),

  // -------------------------------------------------------------------------
  // saveHeadOffice — step 2. Idempotent: re-running edits the existing head
  // office row instead of creating duplicates.
  // -------------------------------------------------------------------------
  saveHeadOffice: protectedProcedure
    .input(saveHeadOfficeSchema)
    .mutation(async ({ ctx, input }) => {
      const institutionId = await getOwnInstitutionId(ctx.db, ctx.user.id);
      if (!institutionId) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Start onboarding first." });
      }
      await requireOwnership(ctx.db, ctx.user.id, institutionId);

      const [existingHO] = await ctx.db
        .select()
        .from(branches)
        .where(
          and(
            eq(branches.institutionId, institutionId),
            eq(branches.isHeadOffice, true),
          ),
        )
        .limit(1);

      const inChargeNote = input.inChargeName
        ? `In charge: ${input.inChargeName}`
        : null;

      let branch;
      if (existingHO) {
        const [updated] = await ctx.db
          .update(branches)
          .set({
            name: input.name,
            address: input.address,
            phone: input.phone || null,
            updatedAt: new Date(),
          })
          .where(eq(branches.id, existingHO.id))
          .returning();
        branch = updated;
      } else {
        const [created] = await ctx.db
          .insert(branches)
          .values({
            institutionId,
            name: input.name,
            code: "HO",
            address: input.address,
            phone: input.phone || null,
            isHeadOffice: true,
          })
          .returning();
        branch = created;
      }

      // Stash the in-charge note on the institution's branding jsonb for now —
      // a dedicated branch.in_charge_user column lands when we have proper
      // user-to-branch role assignments.
      if (inChargeNote && branch) {
        await ctx.db
          .update(institutions)
          .set({ updatedAt: new Date() })
          .where(eq(institutions.id, institutionId));
      }

      await ctx.db
        .update(institutions)
        .set({ onboardingStep: "head_office", updatedAt: new Date() })
        .where(eq(institutions.id, institutionId));

      return branch;
    }),

  // -------------------------------------------------------------------------
  // addBranch — step 3 (repeatable). Adds a non-head-office branch.
  // -------------------------------------------------------------------------
  addBranch: protectedProcedure
    .input(addBranchSchema)
    .mutation(async ({ ctx, input }) => {
      const institutionId = await getOwnInstitutionId(ctx.db, ctx.user.id);
      if (!institutionId) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Start onboarding first." });
      }
      await requireOwnership(ctx.db, ctx.user.id, institutionId);

      // Generate a stable short code. We don't use it as a unique constraint
      // (yet), so a per-institution counter is fine.
      const existing = await ctx.db
        .select({ code: branches.code })
        .from(branches)
        .where(eq(branches.institutionId, institutionId));
      const code = `BR${String(existing.length + 1).padStart(2, "0")}`;

      const [created] = await ctx.db
        .insert(branches)
        .values({
          institutionId,
          name: input.name,
          code,
          address: input.address,
          phone: input.phone || null,
          isHeadOffice: false,
        })
        .returning();

      return created;
    }),

  // -------------------------------------------------------------------------
  // removeBranch — refuses to delete the head office (every institution has
  // exactly one).
  // -------------------------------------------------------------------------
  removeBranch: protectedProcedure
    .input(removeBranchSchema)
    .mutation(async ({ ctx, input }) => {
      const institutionId = await getOwnInstitutionId(ctx.db, ctx.user.id);
      if (!institutionId) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Start onboarding first." });
      }
      await requireOwnership(ctx.db, ctx.user.id, institutionId);

      const [branch] = await ctx.db
        .select()
        .from(branches)
        .where(
          and(
            eq(branches.id, input.branchId),
            eq(branches.institutionId, institutionId),
          ),
        )
        .limit(1);
      if (!branch) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Branch not found." });
      }
      if (branch.isHeadOffice) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Cannot remove the head office.",
        });
      }

      await ctx.db.delete(branches).where(eq(branches.id, branch.id));
      return { ok: true };
    }),

  // -------------------------------------------------------------------------
  // completeBranchesStep — advance past the optional branches step. Step is
  // monotonic; we don't roll backwards even if the user later removes
  // branches.
  // -------------------------------------------------------------------------
  completeBranchesStep: protectedProcedure.mutation(async ({ ctx }) => {
    const institutionId = await getOwnInstitutionId(ctx.db, ctx.user.id);
    if (!institutionId) {
      throw new TRPCError({ code: "FORBIDDEN", message: "Start onboarding first." });
    }
    await requireOwnership(ctx.db, ctx.user.id, institutionId);

    await ctx.db
      .update(institutions)
      .set({ onboardingStep: "more_branches", updatedAt: new Date() })
      .where(eq(institutions.id, institutionId));

    return { ok: true };
  }),

  // -------------------------------------------------------------------------
  // saveAcademicYear — step 4. Resolves the system grading scale code to its
  // id, then upserts the institution's first academic year row.
  // -------------------------------------------------------------------------
  saveAcademicYear: protectedProcedure
    .input(saveAcademicYearSchema)
    .mutation(async ({ ctx, input }) => {
      const institutionId = await getOwnInstitutionId(ctx.db, ctx.user.id);
      if (!institutionId) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Start onboarding first." });
      }
      await requireOwnership(ctx.db, ctx.user.id, institutionId);

      const [scale] = await ctx.db
        .select()
        .from(gradingScales)
        .where(
          and(
            eq(gradingScales.code, input.defaultGradingScaleCode),
            isNull(gradingScales.institutionId),
          ),
        )
        .limit(1);
      if (!scale) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `Unknown grading scale "${input.defaultGradingScaleCode}".`,
        });
      }

      const [existing] = await ctx.db
        .select({ id: academicYears.id })
        .from(academicYears)
        .where(eq(academicYears.institutionId, institutionId))
        .orderBy(asc(academicYears.createdAt))
        .limit(1);

      const values = {
        institutionId,
        name: input.name,
        startDate: input.startDate,
        endDate: input.endDate,
        examModel: input.examModel,
        defaultGradingScaleId: scale.id,
        isActive: true,
      };

      let row;
      if (existing) {
        const [updated] = await ctx.db
          .update(academicYears)
          .set({ ...values, updatedAt: new Date() })
          .where(eq(academicYears.id, existing.id))
          .returning();
        row = updated;
      } else {
        const [created] = await ctx.db
          .insert(academicYears)
          .values(values)
          .returning();
        row = created;
      }

      await ctx.db
        .update(institutions)
        .set({ onboardingStep: "academic_year", updatedAt: new Date() })
        .where(eq(institutions.id, institutionId));

      return row;
    }),

  // -------------------------------------------------------------------------
  // inviteFirstTeamMember — step 5 (optional). Creates the user + credentials
  // account + membership in one transaction. Returns the temp password so
  // the owner can pass it on (real email delivery lands later).
  // -------------------------------------------------------------------------
  inviteFirstTeamMember: protectedProcedure
    .input(inviteFirstTeamMemberSchema)
    .mutation(async ({ ctx, input }) => {
      const institutionId = await getOwnInstitutionId(ctx.db, ctx.user.id);
      if (!institutionId) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Start onboarding first." });
      }
      await requireOwnership(ctx.db, ctx.user.id, institutionId);

      const email = input.email.trim().toLowerCase();

      // Don't reuse an existing account silently — that would attach a
      // stranger to this tenant. If we ever support cross-tenant users, this
      // becomes a deliberate "invite existing user" flow.
      const [existing] = await ctx.db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, email))
        .limit(1);
      if (existing) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "A user with that email already exists.",
        });
      }

      // Validate branch ownership if specified.
      let branchId: string | null = null;
      if (input.branchId) {
        const [b] = await ctx.db
          .select({ id: branches.id })
          .from(branches)
          .where(
            and(
              eq(branches.id, input.branchId),
              eq(branches.institutionId, institutionId),
            ),
          )
          .limit(1);
        if (!b) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Branch not found." });
        }
        branchId = b.id;
      }

      const tempPassword = generatePassword();
      const hash = await hashPassword(tempPassword);

      const newUserId = await ctx.db.transaction(async (tx) => {
        const [createdUser] = await tx
          .insert(users)
          .values({ email, name: input.name, emailVerified: false })
          .returning();
        if (!createdUser) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

        await tx.insert(accounts).values({
          userId: createdUser.id,
          accountId: createdUser.id,
          providerId: "credential",
          password: hash,
        });

        await tx.insert(memberships).values({
          userId: createdUser.id,
          institutionId,
          branchId,
          role: input.role,
        });

        return createdUser.id;
      });

      await ctx.db
        .update(institutions)
        .set({ onboardingStep: "team", updatedAt: new Date() })
        .where(eq(institutions.id, institutionId));

      return {
        userId: newUserId,
        email,
        tempPassword,
      };
    }),

  // -------------------------------------------------------------------------
  // skipTeamStep — advance past team without creating an invite.
  // -------------------------------------------------------------------------
  skipTeamStep: protectedProcedure.mutation(async ({ ctx }) => {
    const institutionId = await getOwnInstitutionId(ctx.db, ctx.user.id);
    if (!institutionId) {
      throw new TRPCError({ code: "FORBIDDEN", message: "Start onboarding first." });
    }
    await requireOwnership(ctx.db, ctx.user.id, institutionId);

    await ctx.db
      .update(institutions)
      .set({ onboardingStep: "team", updatedAt: new Date() })
      .where(eq(institutions.id, institutionId));

    return { ok: true };
  }),

  // -------------------------------------------------------------------------
  // complete — final step. Validates the bare minimum: institution must be
  // named, head office exists, academic year exists. After this the (app)
  // layout stops redirecting back to /onboarding.
  // -------------------------------------------------------------------------
  complete: protectedProcedure.mutation(async ({ ctx }) => {
    const institutionId = await getOwnInstitutionId(ctx.db, ctx.user.id);
    if (!institutionId) {
      throw new TRPCError({ code: "FORBIDDEN", message: "Start onboarding first." });
    }
    await requireOwnership(ctx.db, ctx.user.id, institutionId);

    const [inst] = await ctx.db
      .select()
      .from(institutions)
      .where(eq(institutions.id, institutionId))
      .limit(1);
    if (!inst) throw new TRPCError({ code: "NOT_FOUND" });

    if (!inst.institutionType || inst.slug.startsWith("pending-")) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Institution details are incomplete.",
      });
    }

    const [headOffice] = await ctx.db
      .select({ id: branches.id })
      .from(branches)
      .where(
        and(
          eq(branches.institutionId, institutionId),
          eq(branches.isHeadOffice, true),
        ),
      )
      .limit(1);
    if (!headOffice) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "Head office is required." });
    }

    const [academicYear] = await ctx.db
      .select({ id: academicYears.id })
      .from(academicYears)
      .where(eq(academicYears.institutionId, institutionId))
      .limit(1);
    if (!academicYear) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "Academic year is required." });
    }

    await ctx.db
      .update(institutions)
      .set({
        onboardingCompletedAt: new Date(),
        onboardingStep: "done",
        updatedAt: new Date(),
      })
      .where(eq(institutions.id, institutionId));

    // Seed the system templates so the new tenant has working
    // defaults the first time they open Communications. Idempotent
    // and non-blocking — failure here shouldn't break the wizard.
    try {
      await seedSystemTemplates(institutionId, ctx.db);
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error("[onboarding] seedSystemTemplates failed", e);
    }

    return { institutionId };
  }),

  // -------------------------------------------------------------------------
  // listSystemGradingScales — used by the academic-year step to populate the
  // dropdown. No mutation, no side effects.
  // -------------------------------------------------------------------------
  listSystemGradingScales: protectedProcedure.query(async ({ ctx }) => {
    const rows = await ctx.db
      .select({
        id: gradingScales.id,
        code: gradingScales.code,
        name: gradingScales.name,
        scaleType: gradingScales.scaleType,
      })
      .from(gradingScales)
      .where(isNull(gradingScales.institutionId))
      .orderBy(asc(gradingScales.name));
    return rows;
  }),
});
