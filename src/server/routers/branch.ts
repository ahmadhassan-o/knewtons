// Branch router. Used by the owner shell's branch switcher AND the
// /settings/branches admin page. Reads available to anyone with
// view_dashboard (effectively any active member); mutations gated by
// manage_branches. Owners and platform admins are the only roles that
// hold manage_branches in the current matrix.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, asc, count, eq, isNull, ne, sql } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { router, tenantProcedure, platformAdminProcedure } from "../trpc";
import { branches } from "@/db/schema/branches";
import { institutions } from "@/db/schema/institutions";
import { memberships } from "@/db/schema/memberships";
import { students, staff } from "@/db/schema/people";
import { vouchers } from "@/db/schema/vouchers";
import { users, accounts } from "@/db/schema/auth";
import { auditLogs } from "@/db/schema/audit";
import { plans, subscriptions } from "@/db/schema/billing";
import { academicTerms } from "@/db/schema/academic-terms";
import { expenseCategories } from "@/db/schema/accounts";
import { requirePermission, type Role } from "@/lib/permissions";
import { logAction } from "@/lib/audit";

const branchTypeZ = z.enum(["school", "college"]);

const codeSchema = z
  .string()
  .trim()
  .min(2)
  .max(10)
  .regex(/^[A-Z0-9]+$/, "Uppercase letters and digits only");

// Initials of each word, uppercase, max 4 chars. "Johar Town Campus" → "JTC".
function deriveCode(name: string): string {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("")
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 4);
  return initials || "BR";
}

// Pick a code that doesn't collide with any existing branch in this
// institution. We append a numeric suffix on conflict ("JT" → "JT2").
async function pickUniqueCode(
  database: typeof import("@/db").db,
  institutionId: string,
  base: string,
): Promise<string> {
  const taken = new Set(
    (
      await database
        .select({ code: branches.code })
        .from(branches)
        .where(eq(branches.institutionId, institutionId))
    ).map((r) => r.code),
  );
  if (!taken.has(base)) return base;
  for (let i = 2; i < 100; i++) {
    const candidate = `${base}${i}`.slice(0, 10);
    if (!taken.has(candidate)) return candidate;
  }
  return `${base}${Math.floor(Math.random() * 9000) + 1000}`.slice(0, 10);
}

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

// Mints / updates the branch service-user + Better-Auth credential
// account row. Branch sign-in resolves through the standard
// authClient.signIn.email flow against this user; the human-side team
// list filters out users.kind='branch' so it stays invisible.
async function upsertBranchServiceUser(
  database: typeof import("@/db").db,
  branch: { id: string; name: string; loginUserId: string | null },
  email: string,
  password: string,
): Promise<{ userId: string; isNew: boolean }> {
  const normalisedEmail = email.trim().toLowerCase();
  const hashed = await hashPassword(password);

  // Existing service user: rotate the password + sync email.
  if (branch.loginUserId) {
    const [existing] = await database
      .select({
        id: users.id,
        kind: users.kind,
        email: users.email,
      })
      .from(users)
      .where(eq(users.id, branch.loginUserId))
      .limit(1);
    if (existing) {
      // Refuse to clobber a real user — defensive, shouldn't happen.
      if (existing.kind !== "branch") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Branch login_user_id points at a non-branch user.",
        });
      }
      // If the email is changing, make sure no other user owns it.
      if (existing.email !== normalisedEmail) {
        const [conflict] = await database
          .select({ id: users.id })
          .from(users)
          .where(eq(users.email, normalisedEmail))
          .limit(1);
        if (conflict && conflict.id !== existing.id) {
          throw new TRPCError({
            code: "CONFLICT",
            message: "Another account already uses this email.",
          });
        }
        await database
          .update(users)
          .set({
            email: normalisedEmail,
            name: `${branch.name} branch`,
            updatedAt: new Date(),
          })
          .where(eq(users.id, existing.id));
      }
      // Replace the password on the credential account row.
      const [acct] = await database
        .select({ id: accounts.id })
        .from(accounts)
        .where(
          and(
            eq(accounts.userId, existing.id),
            eq(accounts.providerId, "credential"),
          ),
        )
        .limit(1);
      if (acct) {
        await database
          .update(accounts)
          .set({ password: hashed, updatedAt: new Date() })
          .where(eq(accounts.id, acct.id));
      } else {
        await database.insert(accounts).values({
          userId: existing.id,
          accountId: existing.id,
          providerId: "credential",
          password: hashed,
        });
      }
      return { userId: existing.id, isNew: false };
    }
  }

  // No service user yet — refuse if the email is already taken by a
  // human user.
  const [conflict] = await database
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, normalisedEmail))
    .limit(1);
  if (conflict) {
    throw new TRPCError({
      code: "CONFLICT",
      message: "Another account already uses this email.",
    });
  }

  const [created] = await database
    .insert(users)
    .values({
      email: normalisedEmail,
      name: `${branch.name} branch`,
      kind: "branch",
      emailVerified: true,
    })
    .returning();
  if (!created) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

  await database.insert(accounts).values({
    userId: created.id,
    accountId: created.id,
    providerId: "credential",
    password: hashed,
  });

  await database
    .update(branches)
    .set({ loginUserId: created.id, updatedAt: new Date() })
    .where(eq(branches.id, branch.id));

  return { userId: created.id, isNew: true };
}

// Resolves the institution's current plan limit + this branch's live
// student count in one round-trip. NULL studentLimit means unlimited.
// Exposed to other routers via assertStudentLimit; the tRPC procedure
// further down reuses this for UI indicators.
async function getStudentLimitInfo(
  database: typeof import("@/db").db,
  institutionId: string,
  branchId: string,
): Promise<{
  currentCount: number;
  limit: number | null;
  planName: string;
  planCode: string | null;
}> {
  const [planRow] = await database
    .select({
      planName: plans.name,
      planCode: plans.code,
      studentLimit: plans.studentLimit,
    })
    .from(subscriptions)
    .innerJoin(plans, eq(plans.id, subscriptions.planId))
    .where(eq(subscriptions.institutionId, institutionId))
    .limit(1);

  const [{ live }] = await database
    .select({ live: count() })
    .from(students)
    .where(
      and(eq(students.branchId, branchId), isNull(students.deletedAt)),
    );

  return {
    currentCount: Number(live),
    limit: planRow?.studentLimit ?? null,
    planName: planRow?.planName ?? "—",
    planCode: planRow?.planCode ?? null,
  };
}

// Refuses to proceed if currentCount + additional would exceed the
// branch's plan limit. Caller is responsible for invoking this inside
// a transaction *before* doing the inserts. Throws FORBIDDEN so the
// client can render a clean "upgrade your plan" message.
export async function assertStudentLimit(
  database: typeof import("@/db").db,
  institutionId: string,
  branchId: string,
  additional: number,
): Promise<void> {
  if (additional <= 0) return;
  const info = await getStudentLimitInfo(
    database,
    institutionId,
    branchId,
  );
  if (info.limit === null) return;
  const projected = info.currentCount + additional;
  if (projected > info.limit) {
    const remaining = Math.max(0, info.limit - info.currentCount);
    throw new TRPCError({
      code: "FORBIDDEN",
      message: `Importing ${additional} student${additional === 1 ? "" : "s"} would exceed your ${info.planName} plan limit of ${info.limit} (${info.currentCount} used, ${remaining} remaining). Upgrade to add more.`,
    });
  }
}

// The three terms Pakistani schools default to. Order matters — the
// display_order column is what controls list ordering and term picker
// defaults (latest term = highest display_order).
const DEFAULT_TERM_NAMES: { name: string; displayOrder: number }[] = [
  { name: "1st Term", displayOrder: 1 },
  { name: "2nd Term", displayOrder: 2 },
  { name: "Final Term", displayOrder: 3 },
];

// Seeds the three default academic terms when a branch has none. Safe
// to call repeatedly — it bails out early if the branch already has
// any term rows (active or soft-deleted). Used both by branch.create
// and the manual branch.seedDefaultTerms procedure for existing
// branches.
async function seedDefaultTermsIfMissing(
  database: typeof import("@/db").db,
  branchId: string,
): Promise<{ seeded: number }> {
  const [{ existing }] = await database
    .select({ existing: count() })
    .from(academicTerms)
    .where(eq(academicTerms.branchId, branchId));
  if (Number(existing) > 0) return { seeded: 0 };
  await database
    .insert(academicTerms)
    .values(
      DEFAULT_TERM_NAMES.map((t) => ({
        branchId,
        name: t.name,
        displayOrder: t.displayOrder,
      })),
    );
  return { seeded: DEFAULT_TERM_NAMES.length };
}

// Default expense buckets for a freshly-created branch. Salaries is in
// the list intentionally even though the salaries area writes via a
// separate table — it gives the operator a single rollup category if
// they want to mirror cash outflows on the expense ledger.
const DEFAULT_EXPENSE_CATEGORY_NAMES: { name: string; displayOrder: number }[] = [
  { name: "Utilities", displayOrder: 1 },
  { name: "Rent", displayOrder: 2 },
  { name: "Supplies", displayOrder: 3 },
  { name: "Maintenance", displayOrder: 4 },
  { name: "Transport", displayOrder: 5 },
  { name: "Salaries", displayOrder: 6 },
  { name: "Misc", displayOrder: 7 },
];

// Mirrors seedDefaultTermsIfMissing — bails out when any expense
// category already exists for the branch (active or soft-deleted).
// Called from branch.create and from the manual
// branch.seedDefaultExpenseCategories mutation for pre-existing
// branches.
async function seedDefaultExpenseCategoriesIfMissing(
  database: typeof import("@/db").db,
  branchId: string,
): Promise<{ seeded: number }> {
  const [{ existing }] = await database
    .select({ existing: count() })
    .from(expenseCategories)
    .where(eq(expenseCategories.branchId, branchId));
  if (Number(existing) > 0) return { seeded: 0 };
  await database
    .insert(expenseCategories)
    .values(
      DEFAULT_EXPENSE_CATEGORY_NAMES.map((c) => ({
        branchId,
        name: c.name,
        displayOrder: c.displayOrder,
      })),
    );
  return { seeded: DEFAULT_EXPENSE_CATEGORY_NAMES.length };
}

async function ensureMember(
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
      message: "Head user must be an active member of this institution.",
    });
  }
}

export const branchRouter = router({
  list: tenantProcedure
    .input(z.object({ includeInactive: z.boolean().default(false) }).optional())
    .query(async ({ ctx, input }) => {
      const includeInactive = input?.includeInactive ?? false;
      const conditions = [eq(branches.institutionId, ctx.currentInstitution.id)];
      if (!includeInactive) conditions.push(eq(branches.isActive, true));

      const rows = await ctx.db
        .select({
          branch: branches,
          head: { id: users.id, name: users.name, email: users.email, image: users.image },
        })
        .from(branches)
        .leftJoin(users, eq(branches.headUserId, users.id))
        .where(and(...conditions))
        .orderBy(asc(branches.name));

      // Sort head office to the top regardless of name; everything else
      // alphabetical from the orderBy above.
      return rows.sort(
        (a, b) => Number(b.branch.isHeadOffice) - Number(a.branch.isHeadOffice),
      );
    }),

  get: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      const branch = await getBranchInTenant(ctx.db, ctx.currentInstitution.id, input.id);
      if (!branch) throw new TRPCError({ code: "NOT_FOUND" });
      return branch;
    }),

  create: tenantProcedure
    .input(
      z.object({
        name: z.string().trim().min(2).max(80),
        code: codeSchema.optional(),
        address: z.string().trim().max(500).optional().or(z.literal("")),
        phone: z.string().trim().max(40).optional().or(z.literal("")),
        email: z.string().email().optional().or(z.literal("")),
        headUserId: z.string().min(1).nullable().optional(),
        // School (default) tracks per-month unpaid receipts; college
        // unlocks installment plans on vouchers. Locked at create —
        // only the platform admin can change it later.
        type: branchTypeZ.default("school"),
        // Optional sign-in credentials. Both must be present together
        // for a service user to be minted; either alone is rejected.
        loginEmail: z.string().email().optional(),
        loginPassword: z.string().min(8).max(200).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_branches");

      if (input.headUserId) {
        await ensureMember(ctx.db, ctx.currentInstitution.id, input.headUserId);
      }

      if (
        (input.loginEmail && !input.loginPassword) ||
        (!input.loginEmail && input.loginPassword)
      ) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            "Provide both branch login email and password, or neither.",
        });
      }

      const code = input.code
        ? input.code
        : await pickUniqueCode(
            ctx.db,
            ctx.currentInstitution.id,
            deriveCode(input.name),
          );

      const [created] = await ctx.db
        .insert(branches)
        .values({
          institutionId: ctx.currentInstitution.id,
          name: input.name,
          code,
          address: input.address || null,
          phone: input.phone || null,
          email: input.email || null,
          headUserId: input.headUserId ?? null,
          type: input.type,
          isHeadOffice: false,
          isActive: true,
        })
        .returning();
      if (created) {
        // Seed default academic terms so the branch is usable straight
        // away — no empty-state hop in the settings UI.
        await seedDefaultTermsIfMissing(ctx.db, created.id);
        // Same idea for the accounts module — give the branch a
        // sensible list of expense buckets out of the box.
        await seedDefaultExpenseCategoriesIfMissing(ctx.db, created.id);
      }
      if (created && input.loginEmail && input.loginPassword) {
        await upsertBranchServiceUser(
          ctx.db,
          {
            id: created.id,
            name: created.name,
            loginUserId: null,
          },
          input.loginEmail,
          input.loginPassword,
        );
        await logAction({
          ctx,
          action: "branch.credentials_set",
          entityType: "branch",
          entityId: created.id,
          entityLabel: created.name,
          branchId: created.id,
          details: { email: input.loginEmail.toLowerCase() },
        });
      }
      if (created) {
        await logAction({
          ctx,
          action: "branch.created",
          entityType: "branch",
          entityId: created.id,
          entityLabel: created.name,
          branchId: created.id,
        });
      }
      return created;
    }),

  update: tenantProcedure
    .input(
      z.object({
        id: z.string().min(1),
        name: z.string().trim().min(2).max(80).optional(),
        code: codeSchema.optional(),
        address: z.string().trim().max(500).nullable().optional(),
        phone: z.string().trim().max(40).nullable().optional(),
        email: z.string().email().nullable().optional().or(z.literal("")),
        headUserId: z.string().min(1).nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_branches");

      const existing = await getBranchInTenant(ctx.db, ctx.currentInstitution.id, input.id);
      if (!existing) throw new TRPCError({ code: "NOT_FOUND" });

      if (input.code && input.code !== existing.code) {
        // Per-institution uniqueness on rename.
        const [conflict] = await ctx.db
          .select({ id: branches.id })
          .from(branches)
          .where(
            and(
              eq(branches.institutionId, ctx.currentInstitution.id),
              eq(branches.code, input.code),
              ne(branches.id, existing.id),
            ),
          )
          .limit(1);
        if (conflict) {
          throw new TRPCError({ code: "CONFLICT", message: "Code already used by another branch." });
        }
      }

      if (input.headUserId) {
        await ensureMember(ctx.db, ctx.currentInstitution.id, input.headUserId);
      }

      const emailValue =
        input.email === undefined ? undefined : input.email === "" ? null : input.email;

      const [updated] = await ctx.db
        .update(branches)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.code !== undefined ? { code: input.code } : {}),
          ...(input.address !== undefined ? { address: input.address || null } : {}),
          ...(input.phone !== undefined ? { phone: input.phone || null } : {}),
          ...(emailValue !== undefined ? { email: emailValue } : {}),
          ...(input.headUserId !== undefined ? { headUserId: input.headUserId } : {}),
          updatedAt: new Date(),
        })
        .where(eq(branches.id, input.id))
        .returning();
      if (updated) {
        await logAction({
          ctx,
          action: "branch.updated",
          entityType: "branch",
          entityId: updated.id,
          entityLabel: updated.name,
          branchId: updated.id,
        });
      }
      return updated;
    }),

  deactivate: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_branches");

      const existing = await getBranchInTenant(ctx.db, ctx.currentInstitution.id, input.id);
      if (!existing) throw new TRPCError({ code: "NOT_FOUND" });
      if (existing.isHeadOffice) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Cannot deactivate the head office." });
      }

      const [{ activeCount }] = await ctx.db
        .select({ activeCount: count() })
        .from(branches)
        .where(
          and(
            eq(branches.institutionId, ctx.currentInstitution.id),
            eq(branches.isActive, true),
          ),
        );
      if (Number(activeCount) <= 1) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Cannot deactivate the only active branch.",
        });
      }

      const [updated] = await ctx.db
        .update(branches)
        .set({ isActive: false, updatedAt: new Date() })
        .where(eq(branches.id, input.id))
        .returning();
      return updated;
    }),

  activate: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_branches");

      const existing = await getBranchInTenant(ctx.db, ctx.currentInstitution.id, input.id);
      if (!existing) throw new TRPCError({ code: "NOT_FOUND" });

      const [updated] = await ctx.db
        .update(branches)
        .set({ isActive: true, updatedAt: new Date() })
        .where(eq(branches.id, input.id))
        .returning();
      return updated;
    }),

  // Phase J — HARD delete a branch. Refuses if students, staff, or
  // vouchers (including soft-deleted ones — they keep FK pointers) are
  // attached. Cascades through CASCADE-marked FKs (classes, exams,
  // attendance, fee categories, etc.) and tears down the branch
  // service user if one was minted in Phase G.
  delete: tenantProcedure
    .input(z.object({ branchId: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_branches");

      const existing = await getBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      if (!existing) throw new TRPCError({ code: "NOT_FOUND" });
      if (existing.isHeadOffice) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Cannot delete the head office.",
        });
      }

      // Pre-flight count of dependents that block hard delete (the
      // students/vouchers FKs are RESTRICT). We count even soft-deleted
      // students because the FK still points at them.
      const [{ studentCount }] = await ctx.db
        .select({ studentCount: count() })
        .from(students)
        .where(eq(students.branchId, input.branchId));
      const [{ staffCount }] = await ctx.db
        .select({ staffCount: count() })
        .from(staff)
        .where(eq(staff.branchId, input.branchId));
      const [{ voucherCount }] = await ctx.db
        .select({ voucherCount: count() })
        .from(vouchers)
        .where(eq(vouchers.branchId, input.branchId));

      const blockers: string[] = [];
      if (Number(studentCount) > 0)
        blockers.push(
          `${studentCount} student${Number(studentCount) === 1 ? "" : "s"}`,
        );
      if (Number(voucherCount) > 0)
        blockers.push(
          `${voucherCount} voucher${Number(voucherCount) === 1 ? "" : "s"}`,
        );
      if (Number(staffCount) > 0)
        blockers.push(
          `${staffCount} staff member${Number(staffCount) === 1 ? "" : "s"}`,
        );

      if (blockers.length > 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `This branch has ${blockers.join(", ")}. Remove or transfer them before deleting.`,
        });
      }

      const result = await ctx.db.transaction(async (tx) => {
        // Tear down the branch service user (Phase G) if one exists.
        // Branch login_user_id FK is SET NULL, so dropping the user
        // first is fine. Better-Auth account rows cascade with the
        // user delete.
        if (existing.loginUserId) {
          await tx.delete(users).where(eq(users.id, existing.loginUserId));
        }
        // Delete the branch row. CASCADE FKs (classes, exams, attendance
        // sessions, attendance devices, fee categories, message
        // templates, admission inquiries, memberships) clean up
        // automatically. SET NULL FKs (audit_logs.branchId,
        // messages.branchId, staff.branchId) leave orphans intentionally.
        await tx.delete(branches).where(eq(branches.id, existing.id));
        return { deletedAt: new Date() };
      });

      // Audit log lands on the parent institution since the branch row
      // is gone — branch_id is set to null for that reason.
      await logAction({
        ctx,
        action: "branch.deleted",
        entityType: "branch",
        entityId: existing.id,
        entityLabel: existing.name,
        branchId: null,
        details: {
          name: existing.name,
          code: existing.code,
          type: existing.type,
          studentCount: 0,
          staffCount: 0,
          voucherCount: 0,
        },
      });

      return result;
    }),

  // Operational settings owned by the branch admin: contact info, working
  // days, school timings, head's free-text name. Distinct from the
  // owner-level `update` procedure (which gates on manage_branches);
  // this one requires `manage_students` so reception/branch admins can
  // edit the branch they actually run.
  updateSettings: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        address: z.string().trim().max(500).nullable().optional(),
        phone: z.string().trim().max(40).nullable().optional(),
        email: z.string().email().nullable().optional().or(z.literal("")),
        headName: z.string().trim().max(120).nullable().optional(),
        workingDays: z
          .array(z.enum(["mon", "tue", "wed", "thu", "fri", "sat"]))
          .min(1)
          .optional(),
        saturdayHalfDay: z.boolean().optional(),
        schoolStartTime: z
          .string()
          .regex(/^\d{2}:\d{2}(:\d{2})?$/)
          .nullable()
          .optional(),
        schoolEndTime: z
          .string()
          .regex(/^\d{2}:\d{2}(:\d{2})?$/)
          .nullable()
          .optional(),
        lunchTime: z
          .string()
          .regex(/^\d{2}:\d{2}(:\d{2})?$/)
          .nullable()
          .optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");

      const existing = await getBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      if (!existing) throw new TRPCError({ code: "NOT_FOUND" });

      const emailValue =
        input.email === undefined ? undefined : input.email === "" ? null : input.email;

      const [updated] = await ctx.db
        .update(branches)
        .set({
          ...(input.address !== undefined ? { address: input.address || null } : {}),
          ...(input.phone !== undefined ? { phone: input.phone || null } : {}),
          ...(emailValue !== undefined ? { email: emailValue } : {}),
          ...(input.headName !== undefined
            ? { headName: input.headName || null }
            : {}),
          ...(input.workingDays !== undefined
            ? { workingDays: input.workingDays }
            : {}),
          ...(input.saturdayHalfDay !== undefined
            ? { saturdayHalfDay: input.saturdayHalfDay }
            : {}),
          ...(input.schoolStartTime !== undefined
            ? { schoolStartTime: input.schoolStartTime }
            : {}),
          ...(input.schoolEndTime !== undefined
            ? { schoolEndTime: input.schoolEndTime }
            : {}),
          ...(input.lunchTime !== undefined
            ? { lunchTime: input.lunchTime }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(branches.id, input.branchId))
        .returning();

      if (updated) {
        await logAction({
          ctx,
          action: "branch.settings_updated",
          entityType: "branch",
          entityId: updated.id,
          entityLabel: updated.name,
          branchId: updated.id,
        });
      }
      return updated;
    }),

  // Surfaces plan limit + current live student count for this branch.
  // Used by the bulk-import page (capacity gauge) and the student list
  // banner. View-level permission is enough — the info is non-sensitive.
  studentLimitInfo: tenantProcedure
    .input(z.object({ branchId: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_students");
      const branch = await getBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      if (!branch) throw new TRPCError({ code: "NOT_FOUND" });
      const info = await getStudentLimitInfo(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      const remaining =
        info.limit === null ? null : Math.max(0, info.limit - info.currentCount);
      return {
        currentCount: info.currentCount,
        limit: info.limit,
        planName: info.planName,
        planCode: info.planCode,
        remaining,
        isOverLimit: info.limit !== null && info.currentCount > info.limit,
        isAtLimit: info.limit !== null && info.currentCount === info.limit,
      };
    }),

  // Manual backfill for branches that pre-date the academic-terms
// feature. No-op when the branch already has any terms — safe to call
// repeatedly. Gated on manage_students so a branch admin can run it
// from the settings UI.
  seedDefaultTerms: tenantProcedure
    .input(z.object({ branchId: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");
      const existing = await getBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      if (!existing) throw new TRPCError({ code: "NOT_FOUND" });
      const result = await seedDefaultTermsIfMissing(ctx.db, input.branchId);
      if (result.seeded > 0) {
        await logAction({
          ctx,
          action: "branch.terms_seeded",
          entityType: "branch",
          entityId: existing.id,
          entityLabel: existing.name,
          branchId: existing.id,
          details: { seeded: result.seeded },
        });
      }
      return result;
    }),

  // Manual backfill for branches that pre-date the accounts module.
  // No-op when the branch already has any expense_categories — safe to
  // call repeatedly. Gated on manage_fees, matching the rest of the
  // accounts surface.
  seedDefaultExpenseCategories: tenantProcedure
    .input(z.object({ branchId: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_fees");
      const existing = await getBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      if (!existing) throw new TRPCError({ code: "NOT_FOUND" });
      const result = await seedDefaultExpenseCategoriesIfMissing(
        ctx.db,
        input.branchId,
      );
      if (result.seeded > 0) {
        await logAction({
          ctx,
          action: "branch.expense_categories_seeded",
          entityType: "branch",
          entityId: existing.id,
          entityLabel: existing.name,
          branchId: existing.id,
          details: { seeded: result.seeded },
        });
      }
      return result;
    }),

  // Toggle + tune the per-branch test-rollup behaviour. weightPercent
  // is clamped to 0–50 in the schema; tests carrying more than half the
  // total is a smell, so we cap it deliberately.
  updateTestRollupSettings: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        enabled: z.boolean().optional(),
        weightPercent: z.number().int().min(0).max(50).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");
      const existing = await getBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      if (!existing) throw new TRPCError({ code: "NOT_FOUND" });
      const [updated] = await ctx.db
        .update(branches)
        .set({
          ...(input.enabled !== undefined
            ? { testsRollupEnabled: input.enabled }
            : {}),
          ...(input.weightPercent !== undefined
            ? { testsWeightPercent: input.weightPercent }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(branches.id, input.branchId))
        .returning();
      return updated;
    }),

  setHead: tenantProcedure
    .input(
      z.object({
        id: z.string().min(1),
        headUserId: z.string().min(1).nullable(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_branches");

      const existing = await getBranchInTenant(ctx.db, ctx.currentInstitution.id, input.id);
      if (!existing) throw new TRPCError({ code: "NOT_FOUND" });

      if (input.headUserId) {
        await ensureMember(ctx.db, ctx.currentInstitution.id, input.headUserId);
      }

      const [updated] = await ctx.db
        .update(branches)
        .set({ headUserId: input.headUserId, updatedAt: new Date() })
        .where(eq(branches.id, input.id))
        .returning();
      return updated;
    }),

  // -- Branch sign-in credentials --
  // Reads the linked service user's email + login_enabled flag without
  // ever exposing the hashed password. Returns null when no credentials
  // have been set yet.
  getLoginInfo: tenantProcedure
    .input(z.object({ branchId: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_branches");
      const branch = await getBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      if (!branch) throw new TRPCError({ code: "NOT_FOUND" });
      if (!branch.loginUserId) {
        return {
          loginEnabled: branch.loginEnabled,
          email: null as string | null,
          lastLoginAt: branch.lastLoginAt,
          isSet: false,
        };
      }
      const [user] = await ctx.db
        .select({ email: users.email })
        .from(users)
        .where(eq(users.id, branch.loginUserId))
        .limit(1);
      return {
        loginEnabled: branch.loginEnabled,
        email: user?.email ?? null,
        lastLoginAt: branch.lastLoginAt,
        isSet: !!user?.email,
      };
    }),

  setLoginCredentials: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        email: z.string().email(),
        password: z.string().min(8).max(200),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_branches");
      const branch = await getBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      if (!branch) throw new TRPCError({ code: "NOT_FOUND" });

      const result = await upsertBranchServiceUser(
        ctx.db,
        {
          id: branch.id,
          name: branch.name,
          loginUserId: branch.loginUserId,
        },
        input.email,
        input.password,
      );

      await logAction({
        ctx,
        action: "branch.credentials_set",
        entityType: "branch",
        entityId: branch.id,
        entityLabel: branch.name,
        branchId: branch.id,
        details: {
          email: input.email.toLowerCase(),
          isNew: result.isNew,
        },
      });
      return { ok: true };
    }),

  resetLoginPassword: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        newPassword: z.string().min(8).max(200),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_branches");
      const branch = await getBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      if (!branch) throw new TRPCError({ code: "NOT_FOUND" });
      if (!branch.loginUserId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Set login credentials first.",
        });
      }
      const [user] = await ctx.db
        .select({ id: users.id, email: users.email })
        .from(users)
        .where(eq(users.id, branch.loginUserId))
        .limit(1);
      if (!user) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Branch service user is missing.",
        });
      }
      await upsertBranchServiceUser(
        ctx.db,
        { id: branch.id, name: branch.name, loginUserId: branch.loginUserId },
        user.email,
        input.newPassword,
      );
      await logAction({
        ctx,
        action: "branch.password_reset",
        entityType: "branch",
        entityId: branch.id,
        entityLabel: branch.name,
        branchId: branch.id,
      });
      return { ok: true };
    }),

  // Platform admin only — overrides the branch type lock-down. Used
  // when a tenant initially picked the wrong kind. Audit-logged with
  // from/to so the change is traceable.
  setType: platformAdminProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        type: branchTypeZ,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [existing] = await ctx.db
        .select({
          branch: branches,
          institutionId: institutions.id,
          institutionName: institutions.name,
        })
        .from(branches)
        .innerJoin(institutions, eq(institutions.id, branches.institutionId))
        .where(eq(branches.id, input.branchId))
        .limit(1);
      if (!existing) throw new TRPCError({ code: "NOT_FOUND" });

      if (existing.branch.type === input.type) {
        return existing.branch;
      }

      const [updated] = await ctx.db
        .update(branches)
        .set({ type: input.type, updatedAt: new Date() })
        .where(eq(branches.id, input.branchId))
        .returning();

      // Platform admin actions don't carry a membership row, so we
      // bypass logAction (which needs currentMembership) and insert
      // directly with a 'platform_admin' role snapshot.
      try {
        await ctx.db.insert(auditLogs).values({
          institutionId: existing.institutionId,
          branchId: input.branchId,
          userId: ctx.user.id,
          userEmail: ctx.user.email ?? null,
          userRole: "platform_admin",
          action: "branch.type_changed",
          entityType: "branch",
          entityId: input.branchId,
          entityLabel: existing.branch.name,
          detailsJson: JSON.stringify({
            from: existing.branch.type,
            to: input.type,
            institutionName: existing.institutionName,
          }),
        });
      } catch (e) {
        // eslint-disable-next-line no-console
        console.error("[audit] branch.type_changed log failed", e);
      }

      return updated;
    }),

  toggleLogin: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        enabled: z.boolean(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_branches");
      const branch = await getBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      if (!branch) throw new TRPCError({ code: "NOT_FOUND" });
      const [updated] = await ctx.db
        .update(branches)
        .set({ loginEnabled: input.enabled, updatedAt: new Date() })
        .where(eq(branches.id, branch.id))
        .returning();
      await logAction({
        ctx,
        action: "branch.login_toggled",
        entityType: "branch",
        entityId: branch.id,
        entityLabel: branch.name,
        branchId: branch.id,
        details: { enabled: input.enabled },
      });
      return updated;
    }),
});

// Suppress unused-import lint for sql when the helper isn't referenced.
void sql;
