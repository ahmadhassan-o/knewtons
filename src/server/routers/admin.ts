// Platform admin router. Every procedure is platformAdminProcedure (it does a
// DB-backed is_platform_admin check on each call). Read-write: this is where
// tenants, plans, and impersonation are managed from the super-admin UI.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, asc, count, desc, eq, sql } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { customAlphabet } from "nanoid";
import { router, platformAdminProcedure } from "../trpc";
import { institutions } from "@/db/schema/institutions";
import { branches } from "@/db/schema/branches";
import { memberships } from "@/db/schema/memberships";
import { students } from "@/db/schema/people";
import { vouchers, payments } from "@/db/schema/vouchers";
import { auditLogs } from "@/db/schema/audit";
import { users, accounts, sessions } from "@/db/schema/auth";
import {
  plans,
  features,
  planFeatures,
  subscriptions,
  subscriptionStatusEnum,
} from "@/db/schema/billing";

const subscriptionStatusValues = subscriptionStatusEnum.enumValues;

// 16-char URL-safe random password (caps + digits, no ambiguous chars).
const generatePassword = customAlphabet("ABCDEFGHJKLMNPQRSTUVWXYZ23456789", 16);

const slugSchema = z
  .string()
  .min(2)
  .max(40)
  .regex(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/, "lowercase letters, digits, hyphens");

export const adminRouter = router({
  getDashboardStats: platformAdminProcedure.query(async ({ ctx }) => {
    const [{ totalInstitutions }] = await ctx.db
      .select({ totalInstitutions: count() })
      .from(institutions);

    const statusCounts = await ctx.db
      .select({ status: institutions.subscriptionStatus, n: count() })
      .from(institutions)
      .groupBy(institutions.subscriptionStatus);

    const statusMap = Object.fromEntries(statusCounts.map((r) => [r.status, Number(r.n)]));

    const [{ totalUsers }] = await ctx.db
      .select({ totalUsers: count() })
      .from(users);

    const [{ totalBranches }] = await ctx.db
      .select({ totalBranches: count() })
      .from(branches);

    const recentSignups = await ctx.db
      .select({
        id: institutions.id,
        slug: institutions.slug,
        name: institutions.name,
        subscriptionStatus: institutions.subscriptionStatus,
        createdAt: institutions.createdAt,
      })
      .from(institutions)
      .orderBy(desc(institutions.createdAt))
      .limit(10);

    return {
      totalInstitutions: Number(totalInstitutions),
      activeInstitutions: statusMap["active"] ?? 0,
      trialingInstitutions: statusMap["trialing"] ?? 0,
      expiredInstitutions: (statusMap["expired"] ?? 0) + (statusMap["cancelled"] ?? 0),
      totalUsers: Number(totalUsers),
      totalBranches: Number(totalBranches),
      recentSignups,
    };
  }),

  listInstitutions: platformAdminProcedure
    .input(
      z.object({
        page: z.number().int().min(1).default(1),
        pageSize: z.number().int().min(1).max(100).default(25),
        search: z.string().trim().optional(),
        status: z.enum(subscriptionStatusValues).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const conditions = [];
      if (input.search) {
        const term = `%${input.search}%`;
        conditions.push(sql`(${institutions.name} ILIKE ${term} OR ${institutions.slug} ILIKE ${term})`);
      }
      if (input.status) {
        conditions.push(eq(institutions.subscriptionStatus, input.status));
      }
      const where = conditions.length ? and(...conditions) : undefined;

      const [{ total }] = await ctx.db
        .select({ total: count() })
        .from(institutions)
        .where(where);

      const rows = await ctx.db
        .select({
          institution: institutions,
          subscription: subscriptions,
          plan: plans,
          branchCount: sql<number>`(SELECT count(*) FROM ${branches} WHERE ${branches.institutionId} = ${institutions.id})`,
          memberCount: sql<number>`(SELECT count(*) FROM ${memberships} WHERE ${memberships.institutionId} = ${institutions.id} AND ${memberships.isActive} = true)`,
        })
        .from(institutions)
        .leftJoin(subscriptions, eq(subscriptions.institutionId, institutions.id))
        .leftJoin(plans, eq(plans.id, subscriptions.planId))
        .where(where)
        .orderBy(desc(institutions.createdAt))
        .limit(input.pageSize)
        .offset((input.page - 1) * input.pageSize);

      return {
        rows,
        pagination: {
          page: input.page,
          pageSize: input.pageSize,
          total: Number(total),
          totalPages: Math.max(1, Math.ceil(Number(total) / input.pageSize)),
        },
      };
    }),

  getInstitution: platformAdminProcedure
    .input(z.object({ id: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      const [institution] = await ctx.db
        .select()
        .from(institutions)
        .where(eq(institutions.id, input.id))
        .limit(1);
      if (!institution) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Institution not found." });
      }

      const [subscription] = await ctx.db
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.institutionId, institution.id))
        .limit(1);

      const plan = subscription
        ? (
            await ctx.db
              .select()
              .from(plans)
              .where(eq(plans.id, subscription.planId))
              .limit(1)
          )[0] ?? null
        : null;

      const branchRows = await ctx.db
        .select()
        .from(branches)
        .where(eq(branches.institutionId, institution.id))
        .orderBy(asc(branches.createdAt));

      const memberRows = await ctx.db
        .select({
          membership: memberships,
          user: { id: users.id, name: users.name, email: users.email },
        })
        .from(memberships)
        .innerJoin(users, eq(users.id, memberships.userId))
        .where(eq(memberships.institutionId, institution.id))
        .orderBy(asc(memberships.createdAt));

      const owners = memberRows.filter((m) => m.membership.role === "owner");

      return { institution, subscription: subscription ?? null, plan, branches: branchRows, members: memberRows, owners };
    }),

  createInstitution: platformAdminProcedure
    .input(
      z.object({
        name: z.string().trim().min(2).max(120),
        slug: slugSchema,
        ownerEmail: z.string().email(),
        ownerName: z.string().trim().min(2).max(120),
        planCode: z.string().trim().min(1),
        trialDays: z.number().int().min(0).max(365).optional(),
        customDomain: z.string().trim().toLowerCase().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const ownerEmail = input.ownerEmail.trim().toLowerCase();

      // Pre-flight: slug + plan must be available before we open a transaction.
      const [slugTaken] = await ctx.db
        .select({ id: institutions.id })
        .from(institutions)
        .where(eq(institutions.slug, input.slug))
        .limit(1);
      if (slugTaken) {
        throw new TRPCError({ code: "CONFLICT", message: "Slug already taken." });
      }

      const [plan] = await ctx.db
        .select()
        .from(plans)
        .where(eq(plans.code, input.planCode))
        .limit(1);
      if (!plan) {
        throw new TRPCError({ code: "BAD_REQUEST", message: `Plan "${input.planCode}" not found.` });
      }

      const [existingUser] = await ctx.db
        .select()
        .from(users)
        .where(eq(users.email, ownerEmail))
        .limit(1);

      const tempPassword = existingUser ? null : generatePassword();
      const now = new Date();
      const trialDays = input.trialDays ?? plan.trialDays ?? 0;
      const trialStart = trialDays > 0 ? now : null;
      const trialEnd = trialDays > 0 ? new Date(now.getTime() + trialDays * 24 * 60 * 60 * 1000) : null;
      const status = trialDays > 0 ? "trialing" : "active";
      const periodEnd =
        status === "active" ? new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000) : trialEnd;

      const result = await ctx.db.transaction(async (tx) => {
        // 1. Owner user (create or reuse).
        let ownerUserId: string;
        if (existingUser) {
          ownerUserId = existingUser.id;
        } else {
          const [createdUser] = await tx
            .insert(users)
            .values({ email: ownerEmail, name: input.ownerName, emailVerified: false })
            .returning();
          if (!createdUser) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
          ownerUserId = createdUser.id;

          // Mirror Better-Auth's password account: providerId="credential",
          // accountId=userId, password=hash. Same hashing function so the user
          // can sign in with the temp password we return below.
          const hash = await hashPassword(tempPassword!);
          await tx.insert(accounts).values({
            userId: ownerUserId,
            accountId: ownerUserId,
            providerId: "credential",
            password: hash,
          });
        }

        // 2. Institution.
        const [createdInstitution] = await tx
          .insert(institutions)
          .values({
            slug: input.slug,
            name: input.name,
            customDomain: input.customDomain || null,
            subscriptionStatus: status,
            trialEndsAt: trialEnd,
          })
          .returning();
        if (!createdInstitution) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

        // 3. Head-office branch.
        const [createdBranch] = await tx
          .insert(branches)
          .values({
            institutionId: createdInstitution.id,
            name: "Head Office",
            code: "HO",
            isHeadOffice: true,
          })
          .returning();
        if (!createdBranch) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

        // 4. Owner membership (institution-wide, branchId null).
        await tx.insert(memberships).values({
          userId: ownerUserId,
          institutionId: createdInstitution.id,
          role: "owner",
        });

        // 5. Subscription.
        const [createdSubscription] = await tx
          .insert(subscriptions)
          .values({
            institutionId: createdInstitution.id,
            planId: plan.id,
            status,
            trialStartedAt: trialStart,
            trialEndsAt: trialEnd,
            currentPeriodStart: now,
            currentPeriodEnd: periodEnd,
          })
          .returning();
        if (!createdSubscription) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

        return {
          institution: createdInstitution,
          subscription: createdSubscription,
          ownerUserId,
          ownerEmail,
          tempPassword,
        };
      });

      return result;
    }),

  extendTrial: platformAdminProcedure
    .input(z.object({ institutionId: z.string().min(1), daysToAdd: z.number().int().min(1).max(365) }))
    .mutation(async ({ ctx, input }) => {
      const [sub] = await ctx.db
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.institutionId, input.institutionId))
        .limit(1);
      if (!sub) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Subscription not found for institution." });
      }

      const base = sub.trialEndsAt ?? new Date();
      const newTrialEnd = new Date(base.getTime() + input.daysToAdd * 24 * 60 * 60 * 1000);

      await ctx.db.transaction(async (tx) => {
        await tx
          .update(subscriptions)
          .set({ trialEndsAt: newTrialEnd, status: "trialing", updatedAt: new Date() })
          .where(eq(subscriptions.id, sub.id));
        await tx
          .update(institutions)
          .set({ trialEndsAt: newTrialEnd, subscriptionStatus: "trialing", updatedAt: new Date() })
          .where(eq(institutions.id, input.institutionId));
      });

      return { trialEndsAt: newTrialEnd };
    }),

  changePlan: platformAdminProcedure
    .input(z.object({ institutionId: z.string().min(1), planCode: z.string().min(1), notes: z.string().optional() }))
    .mutation(async ({ ctx, input }) => {
      const [plan] = await ctx.db
        .select()
        .from(plans)
        .where(eq(plans.code, input.planCode))
        .limit(1);
      if (!plan) throw new TRPCError({ code: "BAD_REQUEST", message: "Plan not found." });

      const [sub] = await ctx.db
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.institutionId, input.institutionId))
        .limit(1);
      if (!sub) throw new TRPCError({ code: "NOT_FOUND", message: "Subscription not found." });

      const now = new Date();
      const periodEnd =
        sub.status === "trialing" && sub.trialEndsAt
          ? sub.trialEndsAt
          : new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

      await ctx.db.transaction(async (tx) => {
        await tx
          .update(subscriptions)
          .set({
            planId: plan.id,
            currentPeriodStart: now,
            currentPeriodEnd: periodEnd,
            notes: input.notes ?? sub.notes,
            updatedAt: new Date(),
          })
          .where(eq(subscriptions.id, sub.id));
        await tx
          .update(institutions)
          .set({ subscriptionStatus: sub.status, updatedAt: new Date() })
          .where(eq(institutions.id, input.institutionId));
      });

      return { planId: plan.id, planCode: plan.code, currentPeriodEnd: periodEnd };
    }),

  setSubscriptionStatus: platformAdminProcedure
    .input(
      z.object({
        institutionId: z.string().min(1),
        status: z.enum(subscriptionStatusValues),
        notes: z.string().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [sub] = await ctx.db
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.institutionId, input.institutionId))
        .limit(1);
      if (!sub) throw new TRPCError({ code: "NOT_FOUND", message: "Subscription not found." });

      const cancelledAt = input.status === "cancelled" ? new Date() : sub.cancelledAt;

      await ctx.db.transaction(async (tx) => {
        await tx
          .update(subscriptions)
          .set({
            status: input.status,
            cancelledAt,
            notes: input.notes ?? sub.notes,
            updatedAt: new Date(),
          })
          .where(eq(subscriptions.id, sub.id));
        await tx
          .update(institutions)
          .set({ subscriptionStatus: input.status, updatedAt: new Date() })
          .where(eq(institutions.id, input.institutionId));
      });

      return { status: input.status };
    }),

  listPlans: platformAdminProcedure.query(async ({ ctx }) => {
    const planRows = await ctx.db.select().from(plans).orderBy(asc(plans.displayOrder));
    const allFeatures = await ctx.db.select().from(features).orderBy(asc(features.category), asc(features.code));
    const mappings = await ctx.db.select().from(planFeatures);

    return planRows.map((p) => ({
      ...p,
      featureCodes: mappings
        .filter((m) => m.planId === p.id)
        .map((m) => allFeatures.find((f) => f.id === m.featureId)?.code)
        .filter((c): c is string => Boolean(c)),
    }));
  }),

  updatePlanFeatures: platformAdminProcedure
    .input(z.object({ planId: z.string().min(1), featureCodes: z.array(z.string().min(1)) }))
    .mutation(async ({ ctx, input }) => {
      const [plan] = await ctx.db.select().from(plans).where(eq(plans.id, input.planId)).limit(1);
      if (!plan) throw new TRPCError({ code: "NOT_FOUND", message: "Plan not found." });

      const featureRows = await ctx.db.select().from(features);
      const featureIdByCode = new Map(featureRows.map((f) => [f.code, f.id]));
      const targetIds = input.featureCodes.map((c) => featureIdByCode.get(c)).filter((id): id is string => Boolean(id));
      const unknown = input.featureCodes.filter((c) => !featureIdByCode.has(c));
      if (unknown.length) {
        throw new TRPCError({ code: "BAD_REQUEST", message: `Unknown feature codes: ${unknown.join(", ")}` });
      }

      await ctx.db.transaction(async (tx) => {
        await tx.delete(planFeatures).where(eq(planFeatures.planId, input.planId));
        if (targetIds.length) {
          await tx.insert(planFeatures).values(targetIds.map((featureId) => ({ planId: input.planId, featureId })));
        }
      });

      return { planId: input.planId, featureCount: targetIds.length };
    }),

  impersonate: platformAdminProcedure
    .input(z.object({ institutionId: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const [institution] = await ctx.db
        .select()
        .from(institutions)
        .where(eq(institutions.id, input.institutionId))
        .limit(1);
      if (!institution) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Institution not found." });
      }

      const [owner] = await ctx.db
        .select({
          membership: memberships,
          user: { id: users.id, name: users.name, email: users.email },
        })
        .from(memberships)
        .innerJoin(users, eq(users.id, memberships.userId))
        .where(
          and(
            eq(memberships.institutionId, institution.id),
            eq(memberships.role, "owner"),
            eq(memberships.isActive, true),
          ),
        )
        .orderBy(asc(memberships.createdAt))
        .limit(1);
      if (!owner) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Institution has no active owner to impersonate." });
      }

      // Tag the platform admin's CURRENT session with impersonation metadata.
      // We don't swap to the owner's user — the admin remains themselves, but
      // the (app) shell + tRPC procedures honour these fields to scope data
      // and show the banner. Auto-expires in 1 hour.
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
      await ctx.db
        .update(sessions)
        .set({
          impersonatedInstitutionId: institution.id,
          impersonationExpiresAt: expiresAt,
          updatedAt: new Date(),
        })
        .where(eq(sessions.id, ctx.session.session.id));

      return {
        institutionId: institution.id,
        institutionSlug: institution.slug,
        institutionName: institution.name,
        ownerUserId: owner.user.id,
        ownerEmail: owner.user.email,
        expiresAt,
        redirectUrl: "/dashboard",
      };
    }),

  endImpersonation: platformAdminProcedure.mutation(async ({ ctx }) => {
    await ctx.db
      .update(sessions)
      .set({
        impersonatedInstitutionId: null,
        impersonationExpiresAt: null,
        updatedAt: new Date(),
      })
      .where(eq(sessions.id, ctx.session.session.id));
    return { ok: true };
  }),

  // Phase J — HARD delete a tenant. Refuses if the subscription is
  // still active (cancel it first). Walks the FK chain manually
  // because vouchers→students/branches and payments→vouchers are
  // RESTRICT, which would block a naive cascade through institutions.
  // Order: payments → vouchers (cascades voucher_lines, fee_installments)
  // → students (cascades student_*) → branches (cascades classes, exams,
  // attendance_*, fee_categories, message_templates, admission_inquiries,
  // memberships) → finally institution.
  deleteTenant: platformAdminProcedure
    .input(z.object({ institutionId: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const [inst] = await ctx.db
        .select()
        .from(institutions)
        .where(eq(institutions.id, input.institutionId))
        .limit(1);
      if (!inst) throw new TRPCError({ code: "NOT_FOUND" });

      if (inst.subscriptionStatus === "active") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            "Cancel this tenant's subscription before deleting. Active subscriptions can't be deleted.",
        });
      }

      // Snapshot for audit before delete.
      const [{ branchCount }] = await ctx.db
        .select({ branchCount: count() })
        .from(branches)
        .where(eq(branches.institutionId, inst.id));
      const [{ memberCount }] = await ctx.db
        .select({ memberCount: count() })
        .from(memberships)
        .where(eq(memberships.institutionId, inst.id));
      const [{ studentCount }] = await ctx.db
        .select({ studentCount: count() })
        .from(students)
        .innerJoin(branches, eq(branches.id, students.branchId))
        .where(eq(branches.institutionId, inst.id));

      const branchRows = await ctx.db
        .select({ id: branches.id, loginUserId: branches.loginUserId })
        .from(branches)
        .where(eq(branches.institutionId, inst.id));
      const branchIds = branchRows.map((b) => b.id);
      const branchLoginUserIds = branchRows
        .map((b) => b.loginUserId)
        .filter((v): v is string => !!v);

      await ctx.db.transaction(async (tx) => {
        if (branchIds.length > 0) {
          // Payments are RESTRICT on vouchers; clear them first.
          await tx.execute(sql`
            delete from ${payments}
            where voucher_id in (
              select id from ${vouchers}
              where branch_id in (${sql.join(
                branchIds.map((id) => sql`${id}`),
                sql`, `,
              )})
            )
          `);
          // Vouchers cascade voucher_lines + fee_installments.
          await tx.execute(sql`
            delete from ${vouchers}
            where branch_id in (${sql.join(
              branchIds.map((id) => sql`${id}`),
              sql`, `,
            )})
          `);
          // Students cascade student_guardians, student_classes,
          // student_marks, exam_results, student_concessions,
          // attendance_records.
          await tx.execute(sql`
            delete from ${students}
            where branch_id in (${sql.join(
              branchIds.map((id) => sql`${id}`),
              sql`, `,
            )})
          `);
        }

        // Drop branch service users (Phase G). branches.loginUserId is
        // SET NULL so the order doesn't matter, but we want the
        // service users gone with the tenant.
        if (branchLoginUserIds.length > 0) {
          await tx.execute(sql`
            delete from ${users}
            where id in (${sql.join(
              branchLoginUserIds.map((id) => sql`${id}`),
              sql`, `,
            )})
          `);
        }

        // Cascade chain: institution → branches → classes / exams /
        // attendance / fee_categories / message_templates /
        // admission_inquiries; institution → staff / guardians /
        // memberships / notification_settings / fee_concessions /
        // fee_templates / academic_years / audit_logs / etc.
        await tx
          .delete(institutions)
          .where(eq(institutions.id, inst.id));
      });

      // Audit row in the *deleted* institution would cascade away —
      // store the trace globally on the platform admin's user_id with
      // a null institutionId... wait, audit_logs.institutionId is
      // NOT NULL. So the audit row dies with the institution.
      //
      // Compromise: write to console for the operator, and rely on the
      // git-managed change log. If we want a persistent platform-level
      // audit trail we'd need a separate platform_audit table — out
      // of scope.
      // eslint-disable-next-line no-console
      console.warn("[admin] tenant.deleted", {
        institutionId: inst.id,
        name: inst.name,
        slug: inst.slug,
        branchCount: Number(branchCount),
        memberCount: Number(memberCount),
        studentCount: Number(studentCount),
        deletedByUserId: ctx.user.id,
      });

      return {
        ok: true,
        snapshot: {
          name: inst.name,
          slug: inst.slug,
          branchCount: Number(branchCount),
          memberCount: Number(memberCount),
          studentCount: Number(studentCount),
        },
      };
    }),
});

// Suppress unused-import lints when only types reach into a schema
// module above without being directly referenced in the runtime body.
void auditLogs;
