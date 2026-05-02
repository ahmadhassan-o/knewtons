// User-profile router. Sits at protectedProcedure (the user might not have
// any institution membership yet — e.g. mid-onboarding). Reads + edits the
// user's own row, plus the password-change endpoint that re-uses
// Better-Auth's credential adapter under the hood.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { eq, and } from "drizzle-orm";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { router, protectedProcedure } from "../trpc";
import { users, accounts } from "@/db/schema/auth";

// 13-digit Pakistani CNIC: 5-7-1 split, hyphens optional. Empty string
// allowed so users can clear the value.
const cnicSchema = z
  .string()
  .trim()
  .regex(/^\d{5}-?\d{7}-?\d{1}$/, "CNIC must be 13 digits (5-7-1)")
  .or(z.literal(""));

// Image URLs are either absolute (https://...) or one of our /uploads/
// paths. We don't allow data: URIs — too easy to ship megabytes through.
const imageUrlSchema = z
  .string()
  .max(500)
  .refine(
    (v) => v === "" || v.startsWith("https://") || v.startsWith("/uploads/"),
    "Image must be an https:// URL or an /uploads/ path",
  );

export const profileRouter = router({
  getMine: protectedProcedure.query(async ({ ctx }) => {
    const [row] = await ctx.db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        emailVerified: users.emailVerified,
        image: users.image,
        cnic: users.cnic,
        isPlatformAdmin: users.isPlatformAdmin,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.id, ctx.user.id))
      .limit(1);
    if (!row) throw new TRPCError({ code: "NOT_FOUND" });
    return row;
  }),

  update: protectedProcedure
    .input(
      z.object({
        name: z.string().trim().min(2).max(120).optional(),
        image: imageUrlSchema.nullable().optional(),
        cnic: cnicSchema.nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const imageValue =
        input.image === undefined ? undefined : input.image === "" ? null : input.image;
      const cnicValue =
        input.cnic === undefined ? undefined : input.cnic === "" ? null : input.cnic;

      const [updated] = await ctx.db
        .update(users)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(imageValue !== undefined ? { image: imageValue } : {}),
          ...(cnicValue !== undefined ? { cnic: cnicValue } : {}),
          updatedAt: new Date(),
        })
        .where(eq(users.id, ctx.user.id))
        .returning();
      return updated;
    }),

  // Re-uses Better-Auth's bcrypt utilities directly because the HTTP-style
  // auth.api.changePassword endpoint expects a Headers object we'd have to
  // synthesise here. Behaviour is the same: verify the current password
  // against the credential account, then hash + write the new one.
  changePassword: protectedProcedure
    .input(
      z.object({
        currentPassword: z.string().min(1),
        newPassword: z.string().min(8).max(200),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [account] = await ctx.db
        .select()
        .from(accounts)
        .where(
          and(
            eq(accounts.userId, ctx.user.id),
            eq(accounts.providerId, "credential"),
          ),
        )
        .limit(1);
      if (!account || !account.password) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "No password is set on this account.",
        });
      }

      const ok = await verifyPassword({
        hash: account.password,
        password: input.currentPassword,
      });
      if (!ok) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "Current password is incorrect.",
        });
      }

      const hash = await hashPassword(input.newPassword);
      await ctx.db
        .update(accounts)
        .set({ password: hash, updatedAt: new Date() })
        .where(eq(accounts.id, account.id));

      return { ok: true };
    }),
});
