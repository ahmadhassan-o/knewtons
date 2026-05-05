// Team router. Powers the /settings/team page: listing active members +
// pending invites, sending invites, changing role, removing, resending the
// temp password. Mutations all require manage_team; the only-owner and
// self-* invariants are enforced inline so we never strand a tenant
// without an owner or let someone lock themselves out.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, asc, count, eq } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { customAlphabet } from "nanoid";
import { router, tenantProcedure } from "../trpc";
import { memberships } from "@/db/schema/memberships";
import { branches } from "@/db/schema/branches";
import { users, accounts } from "@/db/schema/auth";
import {
  requirePermission,
  assignableRoles,
  ROLE_LABELS,
  type Role,
} from "@/lib/permissions";
import { sendEmail, renderInviteEmail } from "@/lib/email";
import { env } from "@/env";
import { logAction } from "@/lib/audit";

const generatePassword = customAlphabet("ABCDEFGHJKLMNPQRSTUVWXYZ23456789", 16);

// Roles that can EVER be invited via this router. Owner is excluded — that
// one is minted only by the platform admin or via direct ownership
// transfer (future). Student and parent flow through the people module.
const INVITABLE_ROLES = [
  "branch_admin",
  "accountant",
  "receptionist",
  "academic_coordinator",
  "teacher",
  "class_teacher",
  "hr",
] as const;

const inviteSchema = z.object({
  email: z.string().email(),
  name: z.string().trim().min(2).max(80),
  role: z.enum(INVITABLE_ROLES),
  branchId: z.string().min(1).optional(),
});

async function getMembership(
  database: typeof import("@/db").db,
  membershipId: string,
  institutionId: string,
) {
  const [m] = await database
    .select()
    .from(memberships)
    .where(
      and(
        eq(memberships.id, membershipId),
        eq(memberships.institutionId, institutionId),
      ),
    )
    .limit(1);
  return m ?? null;
}

async function countOwners(
  database: typeof import("@/db").db,
  institutionId: string,
): Promise<number> {
  const [{ n }] = await database
    .select({ n: count() })
    .from(memberships)
    .where(
      and(
        eq(memberships.institutionId, institutionId),
        eq(memberships.role, "owner"),
        eq(memberships.isActive, true),
      ),
    );
  return Number(n);
}

export const teamRouter = router({
  list: tenantProcedure
    .input(
      z
        .object({
          branchId: z.string().min(1).optional(),
          includePending: z.boolean().default(true),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const includePending = input?.includePending ?? true;
      const conditions = [eq(memberships.institutionId, ctx.currentInstitution.id)];
      if (input?.branchId) conditions.push(eq(memberships.branchId, input.branchId));

      const rows = await ctx.db
        .select({
          membership: memberships,
          user: { id: users.id, name: users.name, email: users.email, image: users.image },
          branch: { id: branches.id, name: branches.name, code: branches.code },
        })
        .from(memberships)
        .innerJoin(users, eq(memberships.userId, users.id))
        .leftJoin(branches, eq(memberships.branchId, branches.id))
        .where(and(...conditions))
        .orderBy(asc(memberships.createdAt));

      const active: typeof rows = [];
      const pending: typeof rows = [];
      for (const row of rows) {
        // A pending invite is one we created (invitedAt is set) but the
        // invitee hasn't signed in yet (acceptedAt is null). Older rows
        // (invitedAt null) are treated as already-active.
        if (row.membership.invitedAt && !row.membership.acceptedAt) {
          pending.push(row);
        } else {
          active.push(row);
        }
      }
      return { active, pending: includePending ? pending : [] };
    }),

  invite: tenantProcedure
    .input(inviteSchema)
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_team");

      const allowedRoles = assignableRoles(ctx.currentMembership.role as Role);
      if (!allowedRoles.includes(input.role)) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: `You can't assign the ${input.role} role.`,
        });
      }

      // Branch admins can only assign members to their own branch.
      if (
        ctx.currentMembership.role === "branch_admin" &&
        input.branchId &&
        ctx.currentMembership.branchId &&
        input.branchId !== ctx.currentMembership.branchId
      ) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Branch admins can only invite to their own branch.",
        });
      }

      // Branch sanity check.
      let branchId: string | null = null;
      if (input.branchId) {
        const [b] = await ctx.db
          .select({ id: branches.id })
          .from(branches)
          .where(
            and(
              eq(branches.id, input.branchId),
              eq(branches.institutionId, ctx.currentInstitution.id),
            ),
          )
          .limit(1);
        if (!b) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Branch not found." });
        }
        branchId = b.id;
      }

      const email = input.email.trim().toLowerCase();
      const tempPassword = generatePassword();
      const hash = await hashPassword(tempPassword);

      let branchName: string | null = null;
      if (branchId) {
        const [b] = await ctx.db
          .select({ name: branches.name })
          .from(branches)
          .where(eq(branches.id, branchId))
          .limit(1);
        branchName = b?.name ?? null;
      }

      const result = await ctx.db.transaction(async (tx) => {
        // Find or create the user. If they already exist with the same
        // email we link them to this institution rather than creating a
        // duplicate account, but we still rotate the password so the
        // inviter can hand them fresh credentials. (The user can reset
        // their password later via Better-Auth.)
        const [existingUser] = await tx
          .select()
          .from(users)
          .where(eq(users.email, email))
          .limit(1);

        let userId: string;
        if (existingUser) {
          // Refuse to invite a user already in this tenant.
          const [dupe] = await tx
            .select({ id: memberships.id })
            .from(memberships)
            .where(
              and(
                eq(memberships.userId, existingUser.id),
                eq(memberships.institutionId, ctx.currentInstitution.id),
                eq(memberships.isActive, true),
              ),
            )
            .limit(1);
          if (dupe) {
            throw new TRPCError({
              code: "CONFLICT",
              message: "This user is already a member of your institution.",
            });
          }
          userId = existingUser.id;

          // Replace the credential password (Better-Auth keeps a separate
          // accounts row for the password provider). If they signed up
          // with a different provider we leave the others alone.
          await tx
            .update(accounts)
            .set({ password: hash, updatedAt: new Date() })
            .where(
              and(
                eq(accounts.userId, userId),
                eq(accounts.providerId, "credential"),
              ),
            );
        } else {
          const [createdUser] = await tx
            .insert(users)
            .values({ email, name: input.name, emailVerified: false })
            .returning();
          if (!createdUser) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
          userId = createdUser.id;

          await tx.insert(accounts).values({
            userId,
            accountId: userId,
            providerId: "credential",
            password: hash,
          });
        }

        const [createdMembership] = await tx
          .insert(memberships)
          .values({
            userId,
            institutionId: ctx.currentInstitution.id,
            branchId,
            role: input.role,
            invitedAt: new Date(),
            invitedByUserId: ctx.user.id,
            acceptedAt: null,
            tempPasswordUsed: false,
          })
          .returning();
        if (!createdMembership) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

        return { membershipId: createdMembership.id, userId };
      });

      let emailSent = false;
      let emailError: string | undefined;
      try {
        const inviterName = ctx.user.name ?? ctx.user.email ?? "A teammate";
        const signInUrl = `${env.APP_URL.replace(/\/$/, "")}/sign-in`;
        const rendered = renderInviteEmail({
          inviterName,
          institutionName: ctx.currentInstitution.name,
          inviteeEmail: email,
          role: ROLE_LABELS[input.role as Role] ?? input.role,
          branchName,
          signInUrl,
          tempPassword,
        });
        const sendResult = await sendEmail({
          to: email,
          subject: rendered.subject,
          html: rendered.html,
          text: rendered.text,
        });
        emailSent = !sendResult.skipped;
        if (sendResult.skipped) {
          emailError = "Email service is not configured.";
        }
      } catch (e) {
        emailSent = false;
        emailError =
          e instanceof Error ? e.message : "Email could not be sent.";
      }

      await logAction({
        ctx,
        action: "team.invited",
        entityType: "membership",
        entityId: result.membershipId,
        entityLabel: email,
        branchId,
        details: { role: input.role, email, emailSent },
      });

      return {
        membershipId: result.membershipId,
        email,
        tempPassword,
        emailSent,
        emailError,
      };
    }),

  changeRole: tenantProcedure
    .input(
      z.object({
        membershipId: z.string().min(1),
        role: z.enum([...INVITABLE_ROLES, "owner"] as const),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_team");

      const target = await getMembership(ctx.db, input.membershipId, ctx.currentInstitution.id);
      if (!target) throw new TRPCError({ code: "NOT_FOUND" });

      // Self-promotion to owner is the canonical way someone steals a
      // tenant; refuse it explicitly.
      if (target.userId === ctx.user.id && input.role === "owner") {
        throw new TRPCError({ code: "FORBIDDEN", message: "You can't promote yourself to owner." });
      }

      // Demoting the only owner would orphan the institution. Block it
      // until we have an explicit ownership-transfer flow.
      if (target.role === "owner" && input.role !== "owner") {
        const owners = await countOwners(ctx.db, ctx.currentInstitution.id);
        if (owners <= 1) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Can't change the only owner's role.",
          });
        }
      }

      // Only an existing owner can mint another owner; everyone else is
      // bound by assignableRoles().
      if (input.role === "owner" && ctx.currentMembership.role !== "owner") {
        throw new TRPCError({ code: "FORBIDDEN", message: "Only owners can promote owners." });
      }
      if (input.role !== "owner") {
        const allowed = assignableRoles(ctx.currentMembership.role as Role);
        if (!allowed.includes(input.role as Role)) {
          throw new TRPCError({ code: "FORBIDDEN", message: `You can't assign the ${input.role} role.` });
        }
      }

      const [updated] = await ctx.db
        .update(memberships)
        .set({ role: input.role as Role })
        .where(eq(memberships.id, target.id))
        .returning();
      return updated;
    }),

  removeMember: tenantProcedure
    .input(z.object({ membershipId: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_team");

      const target = await getMembership(ctx.db, input.membershipId, ctx.currentInstitution.id);
      if (!target) throw new TRPCError({ code: "NOT_FOUND" });

      if (target.userId === ctx.user.id) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Use the leave-institution flow to remove yourself.",
        });
      }

      if (target.role === "owner") {
        const owners = await countOwners(ctx.db, ctx.currentInstitution.id);
        if (owners <= 1) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Can't remove the only owner.",
          });
        }
      }

      // Snapshot the email + role before delete so the audit row can
      // record who was removed.
      const [snapshot] = await ctx.db
        .select({ email: users.email })
        .from(users)
        .where(eq(users.id, target.userId))
        .limit(1);

      // Hard delete the membership row. Their user account survives if
      // they're a member of another institution; if not, this is the
      // appropriate cleanup. Historical data (fees, attendance) keeps
      // FK-pointing at users.id so it remains intact.
      await ctx.db.delete(memberships).where(eq(memberships.id, target.id));

      await logAction({
        ctx,
        action: "team.removed",
        entityType: "membership",
        entityId: target.id,
        entityLabel: snapshot?.email ?? null,
        branchId: target.branchId,
        details: { role: target.role, email: snapshot?.email ?? null },
      });

      return { ok: true };
    }),

  resendInvite: tenantProcedure
    .input(z.object({ membershipId: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_team");

      const target = await getMembership(ctx.db, input.membershipId, ctx.currentInstitution.id);
      if (!target) throw new TRPCError({ code: "NOT_FOUND" });

      const [user] = await ctx.db
        .select({ email: users.email, name: users.name })
        .from(users)
        .where(eq(users.id, target.userId))
        .limit(1);
      if (!user) throw new TRPCError({ code: "NOT_FOUND" });

      let branchName: string | null = null;
      if (target.branchId) {
        const [b] = await ctx.db
          .select({ name: branches.name })
          .from(branches)
          .where(eq(branches.id, target.branchId))
          .limit(1);
        branchName = b?.name ?? null;
      }

      const tempPassword = generatePassword();
      const hash = await hashPassword(tempPassword);

      await ctx.db.transaction(async (tx) => {
        await tx
          .update(accounts)
          .set({ password: hash, updatedAt: new Date() })
          .where(
            and(
              eq(accounts.userId, target.userId),
              eq(accounts.providerId, "credential"),
            ),
          );
        await tx
          .update(memberships)
          .set({
            invitedAt: new Date(),
            invitedByUserId: ctx.user.id,
            tempPasswordUsed: false,
          })
          .where(eq(memberships.id, target.id));
      });

      let emailSent = false;
      let emailError: string | undefined;
      try {
        const inviterName = ctx.user.name ?? ctx.user.email ?? "A teammate";
        const signInUrl = `${env.APP_URL.replace(/\/$/, "")}/sign-in`;
        const rendered = renderInviteEmail({
          inviterName,
          institutionName: ctx.currentInstitution.name,
          inviteeEmail: user.email,
          role: ROLE_LABELS[target.role as Role] ?? target.role,
          branchName,
          signInUrl,
          tempPassword,
        });
        const sendResult = await sendEmail({
          to: user.email,
          subject: rendered.subject,
          html: rendered.html,
          text: rendered.text,
        });
        emailSent = !sendResult.skipped;
        if (sendResult.skipped) {
          emailError = "Email service is not configured.";
        }
      } catch (e) {
        emailSent = false;
        emailError =
          e instanceof Error ? e.message : "Email could not be sent.";
      }

      return { email: user.email, tempPassword, emailSent, emailError };
    }),

  getRoleOptions: tenantProcedure.query(({ ctx }) => {
    return assignableRoles(ctx.currentMembership.role as Role);
  }),
});
