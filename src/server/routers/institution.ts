// Institution router. Reads + writes for the owner settings page, plus the
// existing list/getCurrent/create that the onboarding wizard + tenant
// resolver depend on. Mutations are gated by manage_institution; the
// custom-domain mutation additionally requires the `custom_domain` feature.
import { z } from "zod";
import { desc, eq } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { router, protectedProcedure, tenantProcedure } from "../trpc";
import { institutions } from "@/db/schema/institutions";
import { memberships } from "@/db/schema/memberships";
import { academicYears } from "@/db/schema/academics";
import { requirePermission, type Role } from "@/lib/permissions";
import { requireFeature } from "@/lib/feature-gate";

const slugSchema = z
  .string()
  .min(2)
  .max(40)
  .regex(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/, "lowercase letters, digits, hyphens");

// Accepts "#3d4a35" or "3d4a35"; normalises to lowercase with leading #.
const hexColorSchema = z
  .string()
  .regex(/^#?[0-9a-fA-F]{6}$/, "Expected a 6-digit hex like #3d4a35")
  .transform((v) => `#${v.replace(/^#/, "").toLowerCase()}`);

// Conservative domain validator. Doesn't accept IDNs / punycode (rare for
// schools) and rejects schemes — owners just type "school.edu.pk".
const customDomainSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(4)
  .max(253)
  .regex(
    /^(?!-)[a-z0-9-]+(?<!-)(?:\.(?!-)[a-z0-9-]+(?<!-))+$/,
    "Use a plain domain like school.edu.pk (no http://)",
  );

export const institutionRouter = router({
  list: protectedProcedure.query(async ({ ctx }) => {
    const rows = await ctx.db
      .select({ institution: institutions, membership: memberships })
      .from(memberships)
      .innerJoin(institutions, eq(memberships.institutionId, institutions.id))
      .where(eq(memberships.userId, ctx.user.id));
    return rows;
  }),

  getCurrent: tenantProcedure.query(({ ctx }) => ({
    institution: ctx.currentInstitution,
    membership: ctx.currentMembership,
    branch: ctx.currentBranch,
  })),

  // Lightweight academic-year list. Owned by the institution router so any
  // surface that needs to pick a year (fee-template apply dialog, future
  // exam scheme dialogs) can read from one place. Active years are
  // surfaced first; the consumer typically defaults to the active one.
  listAcademicYears: tenantProcedure.query(async ({ ctx }) => {
    const rows = await ctx.db
      .select({
        id: academicYears.id,
        name: academicYears.name,
        isActive: academicYears.isActive,
        startDate: academicYears.startDate,
        endDate: academicYears.endDate,
      })
      .from(academicYears)
      .where(eq(academicYears.institutionId, ctx.currentInstitution.id))
      .orderBy(desc(academicYears.isActive), desc(academicYears.startDate));
    return rows;
  }),

  // Settings page payload. Same scope as getCurrent today, but a separate
  // endpoint so we can broaden it (e.g. add usage / quota counts) without
  // perturbing the wizard or the admin dashboard.
  getMine: tenantProcedure.query(async ({ ctx }) => {
    const [row] = await ctx.db
      .select()
      .from(institutions)
      .where(eq(institutions.id, ctx.currentInstitution.id))
      .limit(1);
    if (!row) throw new TRPCError({ code: "NOT_FOUND" });
    return row;
  }),

  update: tenantProcedure
    .input(
      z.object({
        name: z.string().trim().min(2).max(120).optional(),
        slug: slugSchema.optional(),
        institutionType: z.enum(["school", "college", "school_and_college"]).optional(),
        city: z.string().trim().max(80).optional().or(z.literal("")),
        contactEmail: z.string().email().optional().or(z.literal("")),
        contactPhone: z.string().trim().max(40).optional().or(z.literal("")),
        primaryColorOverride: hexColorSchema.nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_institution");

      if (input.slug) {
        const [conflict] = await ctx.db
          .select({ id: institutions.id })
          .from(institutions)
          .where(eq(institutions.slug, input.slug))
          .limit(1);
        if (conflict && conflict.id !== ctx.currentInstitution.id) {
          throw new TRPCError({ code: "CONFLICT", message: "Slug already taken." });
        }
      }

      const [updated] = await ctx.db
        .update(institutions)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.slug !== undefined ? { slug: input.slug } : {}),
          ...(input.institutionType !== undefined ? { institutionType: input.institutionType } : {}),
          ...(input.city !== undefined ? { city: input.city || null } : {}),
          ...(input.contactEmail !== undefined ? { contactEmail: input.contactEmail || null } : {}),
          ...(input.contactPhone !== undefined ? { contactPhone: input.contactPhone || null } : {}),
          ...(input.primaryColorOverride !== undefined
            ? { primaryColorOverride: input.primaryColorOverride }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(institutions.id, ctx.currentInstitution.id))
        .returning();
      return updated;
    }),

  // The upload route writes the file under /public/uploads/<inst>/... and
  // returns the relative path; this procedure persists that path. Reject
  // anything that isn't an /uploads/ asset so a malicious caller can't aim
  // logoUrl at an arbitrary remote.
  updateLogo: tenantProcedure
    .input(z.object({ logoUrl: z.string().min(1).max(500).nullable() }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_institution");

      if (input.logoUrl !== null && !input.logoUrl.startsWith("/uploads/")) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Logo URL must be an uploaded asset path.",
        });
      }

      const [updated] = await ctx.db
        .update(institutions)
        .set({ logoUrl: input.logoUrl, updatedAt: new Date() })
        .where(eq(institutions.id, ctx.currentInstitution.id))
        .returning();
      return updated;
    }),

  // Single-call branding write — used by the /settings/branding owner
  // page so the form can persist all three branding fields atomically
  // (primary colour, accent colour, logo). Each field is optional;
  // omitting one leaves it as-is, passing null clears it. Same gate +
  // hex / upload-path validation as the per-field mutations above.
  updateBranding: tenantProcedure
    .input(
      z.object({
        primaryColorOverride: hexColorSchema.nullable().optional(),
        accentColorOverride: hexColorSchema.nullable().optional(),
        logoUrl: z.string().min(1).max(500).nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_institution");

      if (
        input.logoUrl !== undefined &&
        input.logoUrl !== null &&
        !input.logoUrl.startsWith("/uploads/")
      ) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Logo URL must be an uploaded asset path.",
        });
      }

      const [updated] = await ctx.db
        .update(institutions)
        .set({
          ...(input.primaryColorOverride !== undefined
            ? { primaryColorOverride: input.primaryColorOverride }
            : {}),
          ...(input.accentColorOverride !== undefined
            ? { accentColorOverride: input.accentColorOverride }
            : {}),
          ...(input.logoUrl !== undefined ? { logoUrl: input.logoUrl } : {}),
          updatedAt: new Date(),
        })
        .where(eq(institutions.id, ctx.currentInstitution.id))
        .returning();
      return updated;
    }),

  // Custom domain is plan-gated. Setting clears the verification timestamp
  // because the new host has to re-prove the CNAME points at us; the
  // verification sweep itself lands in V2 once we wire DNS lookups.
  setCustomDomain: tenantProcedure
    .input(z.object({ customDomain: customDomainSchema.nullable() }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_institution");
      await requireFeature(ctx.db, ctx.currentInstitution.id, "custom_domain");

      if (input.customDomain) {
        const [conflict] = await ctx.db
          .select({ id: institutions.id })
          .from(institutions)
          .where(eq(institutions.customDomain, input.customDomain))
          .limit(1);
        if (conflict && conflict.id !== ctx.currentInstitution.id) {
          throw new TRPCError({ code: "CONFLICT", message: "Domain already claimed." });
        }
      }

      const [updated] = await ctx.db
        .update(institutions)
        .set({
          customDomain: input.customDomain,
          customDomainVerifiedAt: null,
          updatedAt: new Date(),
        })
        .where(eq(institutions.id, ctx.currentInstitution.id))
        .returning();
      return updated;
    }),

  create: protectedProcedure
    .input(
      z.object({
        slug: slugSchema,
        name: z.string().min(2).max(120),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const existing = await ctx.db
        .select({ id: institutions.id })
        .from(institutions)
        .where(eq(institutions.slug, input.slug))
        .limit(1);
      if (existing.length > 0) {
        throw new TRPCError({ code: "CONFLICT", message: "Slug already taken." });
      }

      const [created] = await ctx.db
        .insert(institutions)
        .values({ slug: input.slug, name: input.name })
        .returning();
      if (!created) {
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      }

      await ctx.db.insert(memberships).values({
        userId: ctx.user.id,
        institutionId: created.id,
        role: "owner",
      });

      return created;
    }),
});
