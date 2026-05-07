// Message template router. Reads need view_communications; mutations
// require manage_communications. System templates (is_system: true)
// refuse direct edits — admins clone them first, which yields a
// regular tenant-owned copy they can iterate on.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq } from "drizzle-orm";
import { router, tenantProcedure } from "../trpc";
import { branches } from "@/db/schema/branches";
import { messageTemplates } from "@/db/schema/communications";
import { requirePermission, type Role } from "@/lib/permissions";
import {
  getAvailableVariables,
  interpolateTemplate,
  sampleVariablesFor,
  type TemplateCategory,
} from "@/lib/templates";
import { logAction } from "@/lib/audit";

const categoryEnum = z.enum([
  "fee_reminder",
  "attendance_alert",
  "exam_result",
  "welcome",
  "general",
  "custom",
]);

const channelEnum = z.enum(["sms", "whatsapp", "multi"]);

async function getTemplateInTenant(
  database: typeof import("@/db").db,
  institutionId: string,
  templateId: string,
) {
  const [row] = await database
    .select()
    .from(messageTemplates)
    .where(
      and(
        eq(messageTemplates.id, templateId),
        eq(messageTemplates.institutionId, institutionId),
      ),
    )
    .limit(1);
  return row ?? null;
}

export const messageTemplateRouter = router({
  list: tenantProcedure
    .input(
      z
        .object({
          branchId: z.string().min(1).optional(),
          channel: channelEnum.optional(),
          category: categoryEnum.optional(),
          includeInactive: z.boolean().default(false),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(
        ctx.currentMembership.role as Role,
        "manage_communications",
      );
      const conds = [
        eq(messageTemplates.institutionId, ctx.currentInstitution.id),
      ];
      if (input?.channel)
        conds.push(eq(messageTemplates.channel, input.channel));
      if (input?.category)
        conds.push(eq(messageTemplates.category, input.category));
      if (!input?.includeInactive)
        conds.push(eq(messageTemplates.isActive, true));
      // branchId filter is permissive: a null-branch template is
      // institution-wide, so we include both null + the requested
      // branch when filtering.
      const rows = await ctx.db
        .select()
        .from(messageTemplates)
        .where(and(...conds))
        .orderBy(desc(messageTemplates.isSystem), asc(messageTemplates.name));
      if (!input?.branchId) return rows;
      return rows.filter(
        (r) => r.branchId === null || r.branchId === input.branchId,
      );
    }),

  getById: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      requirePermission(
        ctx.currentMembership.role as Role,
        "manage_communications",
      );
      const tpl = await getTemplateInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!tpl) throw new TRPCError({ code: "NOT_FOUND" });
      return {
        template: tpl,
        availableVariables: getAvailableVariables(
          tpl.category as TemplateCategory,
        ),
      };
    }),

  create: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1).nullable().optional(),
        name: z.string().trim().min(1).max(80),
        category: categoryEnum,
        channel: channelEnum,
        bodyTemplate: z.string().trim().min(1).max(5000),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(
        ctx.currentMembership.role as Role,
        "manage_communications",
      );
      // If branchId is provided, validate it belongs to this tenant.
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
        if (!b)
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Branch not found.",
          });
      }
      const [dupe] = await ctx.db
        .select({ id: messageTemplates.id })
        .from(messageTemplates)
        .where(
          and(
            eq(messageTemplates.institutionId, ctx.currentInstitution.id),
            eq(messageTemplates.name, input.name),
          ),
        )
        .limit(1);
      if (dupe)
        throw new TRPCError({
          code: "CONFLICT",
          message: `A template named "${input.name}" already exists.`,
        });
      const [created] = await ctx.db
        .insert(messageTemplates)
        .values({
          institutionId: ctx.currentInstitution.id,
          branchId: input.branchId ?? null,
          name: input.name,
          category: input.category,
          channel: input.channel,
          bodyTemplate: input.bodyTemplate,
          isSystem: false,
          createdByUserId: ctx.user.id,
        })
        .returning();

      await logAction({
        ctx,
        action: "communication.template_created",
        entityType: "message_template",
        entityId: created?.id ?? null,
        entityLabel: input.name,
      });

      return created;
    }),

  update: tenantProcedure
    .input(
      z.object({
        id: z.string().min(1),
        name: z.string().trim().min(1).max(80).optional(),
        category: categoryEnum.optional(),
        channel: channelEnum.optional(),
        bodyTemplate: z.string().trim().min(1).max(5000).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(
        ctx.currentMembership.role as Role,
        "manage_communications",
      );
      const tpl = await getTemplateInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!tpl) throw new TRPCError({ code: "NOT_FOUND" });
      if (tpl.isSystem) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            "System templates can't be edited directly. Clone first.",
        });
      }
      if (input.name && input.name !== tpl.name) {
        const [dupe] = await ctx.db
          .select({ id: messageTemplates.id })
          .from(messageTemplates)
          .where(
            and(
              eq(messageTemplates.institutionId, ctx.currentInstitution.id),
              eq(messageTemplates.name, input.name),
            ),
          )
          .limit(1);
        if (dupe)
          throw new TRPCError({
            code: "CONFLICT",
            message: `A template named "${input.name}" already exists.`,
          });
      }
      const [updated] = await ctx.db
        .update(messageTemplates)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.category !== undefined
            ? { category: input.category }
            : {}),
          ...(input.channel !== undefined ? { channel: input.channel } : {}),
          ...(input.bodyTemplate !== undefined
            ? { bodyTemplate: input.bodyTemplate }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(messageTemplates.id, tpl.id))
        .returning();

      await logAction({
        ctx,
        action: "communication.template_updated",
        entityType: "message_template",
        entityId: tpl.id,
        entityLabel: updated?.name ?? tpl.name,
      });

      return updated;
    }),

  clone: tenantProcedure
    .input(
      z.object({
        id: z.string().min(1),
        newName: z.string().trim().min(1).max(80),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(
        ctx.currentMembership.role as Role,
        "manage_communications",
      );
      const tpl = await getTemplateInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!tpl) throw new TRPCError({ code: "NOT_FOUND" });

      const [dupe] = await ctx.db
        .select({ id: messageTemplates.id })
        .from(messageTemplates)
        .where(
          and(
            eq(messageTemplates.institutionId, ctx.currentInstitution.id),
            eq(messageTemplates.name, input.newName),
          ),
        )
        .limit(1);
      if (dupe)
        throw new TRPCError({
          code: "CONFLICT",
          message: `A template named "${input.newName}" already exists.`,
        });

      const [created] = await ctx.db
        .insert(messageTemplates)
        .values({
          institutionId: tpl.institutionId,
          branchId: tpl.branchId,
          name: input.newName,
          category: tpl.category,
          channel: tpl.channel,
          bodyTemplate: tpl.bodyTemplate,
          isSystem: false,
          createdByUserId: ctx.user.id,
        })
        .returning();
      return created;
    }),

  deactivate: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(
        ctx.currentMembership.role as Role,
        "manage_communications",
      );
      const tpl = await getTemplateInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!tpl) throw new TRPCError({ code: "NOT_FOUND" });
      const [updated] = await ctx.db
        .update(messageTemplates)
        .set({ isActive: false, updatedAt: new Date() })
        .where(eq(messageTemplates.id, tpl.id))
        .returning();
      return updated;
    }),

  activate: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(
        ctx.currentMembership.role as Role,
        "manage_communications",
      );
      const tpl = await getTemplateInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!tpl) throw new TRPCError({ code: "NOT_FOUND" });
      const [updated] = await ctx.db
        .update(messageTemplates)
        .set({ isActive: true, updatedAt: new Date() })
        .where(eq(messageTemplates.id, tpl.id))
        .returning();
      return updated;
    }),

  // Returns the rendered preview using either supplied sample
  // variables or the seeded sample set for the template's category.
  previewWithSampleData: tenantProcedure
    .input(
      z.object({
        id: z.string().min(1),
        sampleVariables: z.record(z.string(), z.string()).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(
        ctx.currentMembership.role as Role,
        "manage_communications",
      );
      const tpl = await getTemplateInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!tpl) throw new TRPCError({ code: "NOT_FOUND" });
      const samples =
        input.sampleVariables ??
        sampleVariablesFor(tpl.category as TemplateCategory);
      return {
        body: interpolateTemplate(tpl.bodyTemplate, samples),
        availableVariables: getAvailableVariables(
          tpl.category as TemplateCategory,
        ),
      };
    }),

  // Render a body string against arbitrary sample data — used by the
  // compose UI's "preview" button before a template is saved.
  previewBody: tenantProcedure
    .input(
      z.object({
        body: z.string().min(1),
        category: categoryEnum.default("general"),
        sampleVariables: z.record(z.string(), z.string()).optional(),
      }),
    )
    .query(({ input }) => {
      const samples =
        input.sampleVariables ??
        sampleVariablesFor(input.category as TemplateCategory);
      return {
        body: interpolateTemplate(input.body, samples),
        availableVariables: getAvailableVariables(
          input.category as TemplateCategory,
        ),
      };
    }),
});
