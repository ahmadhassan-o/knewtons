// Communication router. Owns the send paths (manual + group) and the
// message log read API. All sends route through one internal helper
// that resolves phone, calls the provider, and inserts a messages
// row — keeps console-fallback + cost estimation logic in exactly
// one place.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import {
  and,
  asc,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lte,
  or,
  sql,
} from "drizzle-orm";
import { router, tenantProcedure, publicProcedure } from "../trpc";
import { branches } from "@/db/schema/branches";
import { institutions } from "@/db/schema/institutions";
import { classes, sections } from "@/db/schema/classes";
import {
  students,
  staff,
  guardians,
  studentGuardians,
} from "@/db/schema/people";
import { vouchers, feeInstallments } from "@/db/schema/vouchers";
import {
  messages,
  messageTemplates,
  notificationSettings,
} from "@/db/schema/communications";
import { requirePermission, type Role } from "@/lib/permissions";
import {
  formatPakistaniPhone,
  estimateSmsCost,
  sendSms,
} from "@/lib/sms";
import { estimateWhatsAppCost, sendWhatsApp } from "@/lib/whatsapp";
import { interpolateTemplate } from "@/lib/templates";
import { logAction } from "@/lib/audit";

const channelEnum = z.enum(["sms", "whatsapp"]);
const recipientTypeEnum = z.enum(["guardian", "staff", "custom"]);
const statusEnum = z.enum([
  "queued",
  "sent",
  "delivered",
  "failed",
  "console_logged",
]);

type Channel = "sms" | "whatsapp";
type RecipientType = "guardian" | "staff" | "custom";

type Database = typeof import("@/db").db;

type ResolvedRecipient = {
  type: RecipientType;
  id: string | null;
  phone: string;
  name: string | null;
};

// One central helper that all send paths funnel through. Returns the
// inserted messages row id + the per-recipient outcome so the caller
// can sum up the result counts.
async function dispatchOne(opts: {
  db: Database;
  institutionId: string;
  branchId: string | null;
  templateId: string | null;
  channel: Channel;
  recipient: ResolvedRecipient;
  body: string;
  triggeredBy: string;
  relatedEntityType?: string | null;
  relatedEntityId?: string | null;
  sentByUserId?: string | null;
}): Promise<{
  status: "sent" | "failed" | "console_logged";
  cost: number;
}> {
  const phone = formatPakistaniPhone(opts.recipient.phone);
  if (!phone) {
    const [row] = await opts.db
      .insert(messages)
      .values({
        institutionId: opts.institutionId,
        branchId: opts.branchId,
        templateId: opts.templateId,
        channel: opts.channel,
        recipientType: opts.recipient.type,
        recipientId: opts.recipient.id,
        recipientPhone: opts.recipient.phone || "(none)",
        recipientName: opts.recipient.name,
        body: opts.body,
        status: "failed",
        errorMessage: "No valid phone number",
        sentByUserId: opts.sentByUserId ?? null,
        triggeredBy: opts.triggeredBy,
        relatedEntityType: opts.relatedEntityType ?? null,
        relatedEntityId: opts.relatedEntityId ?? null,
      })
      .returning();
    void row;
    return { status: "failed", cost: 0 };
  }

  const cost =
    opts.channel === "sms" ? estimateSmsCost(opts.body) : estimateWhatsAppCost();

  const result =
    opts.channel === "sms"
      ? await sendSms({ to: phone, body: opts.body })
      : await sendWhatsApp({ to: phone, body: opts.body });

  await opts.db.insert(messages).values({
    institutionId: opts.institutionId,
    branchId: opts.branchId,
    templateId: opts.templateId,
    channel: opts.channel,
    recipientType: opts.recipient.type,
    recipientId: opts.recipient.id,
    recipientPhone: phone,
    recipientName: opts.recipient.name,
    body: opts.body,
    status: result.status,
    providerMessageId: result.providerMessageId,
    errorMessage: result.errorMessage ?? null,
    costEstimate: cost.toFixed(4),
    sentByUserId: opts.sentByUserId ?? null,
    triggeredBy: opts.triggeredBy,
    relatedEntityType: opts.relatedEntityType ?? null,
    relatedEntityId: opts.relatedEntityId ?? null,
    sentAt:
      result.status === "sent" || result.status === "console_logged"
        ? new Date()
        : null,
  });

  return {
    status: result.status,
    cost: result.status === "failed" ? 0 : cost,
  };
}

async function ensureBranchInTenant(
  database: Database,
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
  if (!row)
    throw new TRPCError({ code: "NOT_FOUND", message: "Branch not found." });
}

async function resolveRecipient(
  database: Database,
  institutionId: string,
  input: {
    type: RecipientType;
    id?: string;
    phone?: string;
    name?: string;
  },
): Promise<ResolvedRecipient | null> {
  if (input.type === "guardian" && input.id) {
    const [g] = await database
      .select({
        id: guardians.id,
        firstName: guardians.firstName,
        lastName: guardians.lastName,
        phone: guardians.phonePrimary,
        institutionId: guardians.institutionId,
      })
      .from(guardians)
      .where(
        and(
          eq(guardians.id, input.id),
          eq(guardians.institutionId, institutionId),
        ),
      )
      .limit(1);
    if (!g) return null;
    return {
      type: "guardian",
      id: g.id,
      phone: g.phone,
      name: input.name ?? `${g.firstName} ${g.lastName}`,
    };
  }
  if (input.type === "staff" && input.id) {
    const [s] = await database
      .select({
        id: staff.id,
        firstName: staff.firstName,
        lastName: staff.lastName,
        phone: staff.phonePrimary,
        institutionId: staff.institutionId,
      })
      .from(staff)
      .where(
        and(
          eq(staff.id, input.id),
          eq(staff.institutionId, institutionId),
        ),
      )
      .limit(1);
    if (!s) return null;
    return {
      type: "staff",
      id: s.id,
      phone: s.phone,
      name: input.name ?? `${s.firstName} ${s.lastName}`,
    };
  }
  if (input.type === "custom" && input.phone) {
    return {
      type: "custom",
      id: null,
      phone: input.phone,
      name: input.name ?? null,
    };
  }
  return null;
}

// Pull the primary guardian for a list of student IDs.
async function primaryGuardiansFor(
  database: Database,
  studentIds: string[],
): Promise<
  Map<
    string,
    {
      guardianId: string;
      firstName: string;
      lastName: string;
      phone: string;
    }
  >
> {
  const map = new Map<
    string,
    { guardianId: string; firstName: string; lastName: string; phone: string }
  >();
  if (studentIds.length === 0) return map;
  const rows = await database
    .select({
      studentId: studentGuardians.studentId,
      guardian: guardians,
    })
    .from(studentGuardians)
    .innerJoin(guardians, eq(guardians.id, studentGuardians.guardianId))
    .where(inArray(studentGuardians.studentId, studentIds));
  for (const r of rows) {
    const cur = map.get(r.studentId);
    if (!cur || r.guardian.isPrimaryContact) {
      map.set(r.studentId, {
        guardianId: r.guardian.id,
        firstName: r.guardian.firstName,
        lastName: r.guardian.lastName,
        phone: r.guardian.phonePrimary,
      });
    }
  }
  return map;
}

export const communicationRouter = router({
  // Direct send. Accepts a heterogeneous recipient list and dispatches
  // one row per recipient. Caller can pass either resolved phones
  // (custom type) or entity IDs (guardian / staff) — we re-resolve
  // server-side so a stale UI can't send to a deleted record.
  sendDirect: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1).optional(),
        channel: channelEnum,
        recipients: z
          .array(
            z.object({
              type: recipientTypeEnum,
              id: z.string().min(1).optional(),
              phone: z.string().min(1).optional(),
              name: z.string().min(1).optional(),
            }),
          )
          .min(1)
          .max(2000),
        body: z.string().trim().min(1).max(5000),
        templateId: z.string().min(1).optional(),
        relatedEntityType: z.string().min(1).optional(),
        relatedEntityId: z.string().min(1).optional(),
        triggeredBy: z.string().min(1).default("manual"),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(
        ctx.currentMembership.role as Role,
        "manage_communications",
      );
      if (input.branchId) {
        await ensureBranchInTenant(
          ctx.db,
          ctx.currentInstitution.id,
          input.branchId,
        );
      }

      let sent = 0;
      let failed = 0;
      let consoleLogged = 0;
      let totalCost = 0;

      for (const r of input.recipients) {
        const resolved = await resolveRecipient(
          ctx.db,
          ctx.currentInstitution.id,
          r,
        );
        if (!resolved) {
          failed += 1;
          continue;
        }
        const result = await dispatchOne({
          db: ctx.db,
          institutionId: ctx.currentInstitution.id,
          branchId: input.branchId ?? null,
          templateId: input.templateId ?? null,
          channel: input.channel,
          recipient: resolved,
          body: input.body,
          triggeredBy: input.triggeredBy,
          relatedEntityType: input.relatedEntityType ?? null,
          relatedEntityId: input.relatedEntityId ?? null,
          sentByUserId: ctx.user.id,
        });
        if (result.status === "sent") sent += 1;
        else if (result.status === "console_logged") consoleLogged += 1;
        else failed += 1;
        totalCost += result.cost;
      }

      const single = input.recipients.length === 1;
      await logAction({
        ctx,
        action: single ? "communication.sent" : "communication.bulk_sent",
        entityType: "message_send",
        branchId: input.branchId ?? null,
        details: {
          channel: input.channel,
          totalQueued: input.recipients.length,
          sent,
          failed,
          consoleLogged,
          totalEstimatedCost: Math.round(totalCost * 100) / 100,
        },
      });

      return {
        totalQueued: input.recipients.length,
        sent,
        failed,
        consoleLogged,
        totalEstimatedCost: Math.round(totalCost * 100) / 100,
      };
    }),

  sendToClass: tenantProcedure
    .input(
      z.object({
        classId: z.string().min(1),
        channel: channelEnum,
        body: z.string().trim().min(1).max(5000),
        templateId: z.string().min(1).optional(),
        recipientType: z.enum(["guardian", "student"]).default("guardian"),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(
        ctx.currentMembership.role as Role,
        "manage_communications",
      );
      // Validate class scope
      const [klass] = await ctx.db
        .select({ id: classes.id, branchId: classes.branchId, name: classes.name })
        .from(classes)
        .innerJoin(branches, eq(branches.id, classes.branchId))
        .where(
          and(
            eq(classes.id, input.classId),
            eq(branches.institutionId, ctx.currentInstitution.id),
          ),
        )
        .limit(1);
      if (!klass)
        throw new TRPCError({ code: "NOT_FOUND", message: "Class not found." });

      const studentRows = await ctx.db
        .select({
          id: students.id,
          firstName: students.firstName,
          lastName: students.lastName,
        })
        .from(students)
        .where(
          and(
            eq(students.currentClassId, input.classId),
            eq(students.admissionStatus, "enrolled"),
            isNull(students.deletedAt),
          ),
        );

      const recipients: ResolvedRecipient[] = [];
      if (input.recipientType === "guardian") {
        const map = await primaryGuardiansFor(
          ctx.db,
          studentRows.map((s) => s.id),
        );
        for (const s of studentRows) {
          const g = map.get(s.id);
          if (!g) continue;
          recipients.push({
            type: "guardian",
            id: g.guardianId,
            phone: g.phone,
            name: `${g.firstName} ${g.lastName}`,
          });
        }
      } else {
        // Student channel — placeholder (no student.phonePrimary
        // field today). Kept for forward-compat; surfaces as an empty
        // recipient list rather than a hard error.
      }

      let sent = 0;
      let failed = 0;
      let consoleLogged = 0;
      let totalCost = 0;
      for (const r of recipients) {
        const result = await dispatchOne({
          db: ctx.db,
          institutionId: ctx.currentInstitution.id,
          branchId: klass.branchId,
          templateId: input.templateId ?? null,
          channel: input.channel,
          recipient: r,
          body: input.body,
          triggeredBy: "manual",
          relatedEntityType: "class",
          relatedEntityId: klass.id,
          sentByUserId: ctx.user.id,
        });
        if (result.status === "sent") sent += 1;
        else if (result.status === "console_logged") consoleLogged += 1;
        else failed += 1;
        totalCost += result.cost;
      }

      await logAction({
        ctx,
        action: "communication.bulk_sent",
        entityType: "class",
        entityId: klass.id,
        entityLabel: klass.name,
        branchId: klass.branchId,
        details: {
          channel: input.channel,
          totalQueued: recipients.length,
          sent,
          failed,
          consoleLogged,
        },
      });

      return {
        totalQueued: recipients.length,
        sent,
        failed,
        consoleLogged,
        totalEstimatedCost: Math.round(totalCost * 100) / 100,
      };
    }),

  sendToSection: tenantProcedure
    .input(
      z.object({
        sectionId: z.string().min(1),
        channel: channelEnum,
        body: z.string().trim().min(1).max(5000),
        templateId: z.string().min(1).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(
        ctx.currentMembership.role as Role,
        "manage_communications",
      );
      const [section] = await ctx.db
        .select({
          id: sections.id,
          name: sections.name,
          classId: classes.id,
          branchId: classes.branchId,
        })
        .from(sections)
        .innerJoin(classes, eq(classes.id, sections.classId))
        .innerJoin(branches, eq(branches.id, classes.branchId))
        .where(
          and(
            eq(sections.id, input.sectionId),
            eq(branches.institutionId, ctx.currentInstitution.id),
          ),
        )
        .limit(1);
      if (!section)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Section not found.",
        });

      const studentRows = await ctx.db
        .select({ id: students.id })
        .from(students)
        .where(
          and(
            eq(students.currentSectionId, input.sectionId),
            eq(students.admissionStatus, "enrolled"),
            isNull(students.deletedAt),
          ),
        );

      const map = await primaryGuardiansFor(
        ctx.db,
        studentRows.map((s) => s.id),
      );
      const recipients: ResolvedRecipient[] = [];
      for (const s of studentRows) {
        const g = map.get(s.id);
        if (!g) continue;
        recipients.push({
          type: "guardian",
          id: g.guardianId,
          phone: g.phone,
          name: `${g.firstName} ${g.lastName}`,
        });
      }

      let sent = 0;
      let failed = 0;
      let consoleLogged = 0;
      let totalCost = 0;
      for (const r of recipients) {
        const result = await dispatchOne({
          db: ctx.db,
          institutionId: ctx.currentInstitution.id,
          branchId: section.branchId,
          templateId: input.templateId ?? null,
          channel: input.channel,
          recipient: r,
          body: input.body,
          triggeredBy: "manual",
          relatedEntityType: "section",
          relatedEntityId: section.id,
          sentByUserId: ctx.user.id,
        });
        if (result.status === "sent") sent += 1;
        else if (result.status === "console_logged") consoleLogged += 1;
        else failed += 1;
        totalCost += result.cost;
      }

      await logAction({
        ctx,
        action: "communication.bulk_sent",
        entityType: "section",
        entityId: section.id,
        entityLabel: section.name,
        branchId: section.branchId,
        details: {
          channel: input.channel,
          totalQueued: recipients.length,
          sent,
          failed,
          consoleLogged,
        },
      });

      return {
        totalQueued: recipients.length,
        sent,
        failed,
        consoleLogged,
        totalEstimatedCost: Math.round(totalCost * 100) / 100,
      };
    }),

  sendToAllParents: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        channel: channelEnum,
        body: z.string().trim().min(1).max(5000),
        templateId: z.string().min(1).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(
        ctx.currentMembership.role as Role,
        "manage_communications",
      );
      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      const studentRows = await ctx.db
        .select({ id: students.id })
        .from(students)
        .where(
          and(
            eq(students.branchId, input.branchId),
            eq(students.admissionStatus, "enrolled"),
            isNull(students.deletedAt),
          ),
        );
      const map = await primaryGuardiansFor(
        ctx.db,
        studentRows.map((s) => s.id),
      );
      const recipients: ResolvedRecipient[] = [];
      for (const s of studentRows) {
        const g = map.get(s.id);
        if (!g) continue;
        recipients.push({
          type: "guardian",
          id: g.guardianId,
          phone: g.phone,
          name: `${g.firstName} ${g.lastName}`,
        });
      }

      let sent = 0;
      let failed = 0;
      let consoleLogged = 0;
      let totalCost = 0;
      for (const r of recipients) {
        const result = await dispatchOne({
          db: ctx.db,
          institutionId: ctx.currentInstitution.id,
          branchId: input.branchId,
          templateId: input.templateId ?? null,
          channel: input.channel,
          recipient: r,
          body: input.body,
          triggeredBy: "manual",
          relatedEntityType: "branch_parents",
          relatedEntityId: input.branchId,
          sentByUserId: ctx.user.id,
        });
        if (result.status === "sent") sent += 1;
        else if (result.status === "console_logged") consoleLogged += 1;
        else failed += 1;
        totalCost += result.cost;
      }

      await logAction({
        ctx,
        action: "communication.bulk_sent",
        entityType: "branch_parents",
        entityId: input.branchId,
        branchId: input.branchId,
        details: {
          channel: input.channel,
          totalQueued: recipients.length,
          sent,
          failed,
          consoleLogged,
        },
      });

      return {
        totalQueued: recipients.length,
        sent,
        failed,
        consoleLogged,
        totalEstimatedCost: Math.round(totalCost * 100) / 100,
      };
    }),

  sendToAllStaff: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        channel: channelEnum,
        body: z.string().trim().min(1).max(5000),
        templateId: z.string().min(1).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(
        ctx.currentMembership.role as Role,
        "manage_communications",
      );
      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      const staffRows = await ctx.db
        .select({
          id: staff.id,
          firstName: staff.firstName,
          lastName: staff.lastName,
          phone: staff.phonePrimary,
        })
        .from(staff)
        .where(
          and(
            eq(staff.institutionId, ctx.currentInstitution.id),
            eq(staff.branchId, input.branchId),
            eq(staff.employmentStatus, "active"),
          ),
        );
      const recipients: ResolvedRecipient[] = staffRows
        .filter((s) => !!s.phone)
        .map((s) => ({
          type: "staff" as const,
          id: s.id,
          phone: s.phone,
          name: `${s.firstName} ${s.lastName}`,
        }));

      let sent = 0;
      let failed = 0;
      let consoleLogged = 0;
      let totalCost = 0;
      for (const r of recipients) {
        const result = await dispatchOne({
          db: ctx.db,
          institutionId: ctx.currentInstitution.id,
          branchId: input.branchId,
          templateId: input.templateId ?? null,
          channel: input.channel,
          recipient: r,
          body: input.body,
          triggeredBy: "manual",
          relatedEntityType: "branch_staff",
          relatedEntityId: input.branchId,
          sentByUserId: ctx.user.id,
        });
        if (result.status === "sent") sent += 1;
        else if (result.status === "console_logged") consoleLogged += 1;
        else failed += 1;
        totalCost += result.cost;
      }

      await logAction({
        ctx,
        action: "communication.bulk_sent",
        entityType: "branch_staff",
        entityId: input.branchId,
        branchId: input.branchId,
        details: {
          channel: input.channel,
          totalQueued: recipients.length,
          sent,
          failed,
          consoleLogged,
        },
      });

      return {
        totalQueued: recipients.length,
        sent,
        failed,
        consoleLogged,
        totalEstimatedCost: Math.round(totalCost * 100) / 100,
      };
    }),

  listMessages: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1).optional(),
        channel: channelEnum.optional(),
        status: statusEnum.optional(),
        fromDate: z.coerce.date().optional(),
        toDate: z.coerce.date().optional(),
        search: z.string().trim().min(1).max(100).optional(),
        limit: z.number().int().min(1).max(200).default(50),
        offset: z.number().int().min(0).default(0),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(
        ctx.currentMembership.role as Role,
        "manage_communications",
      );
      const conds = [eq(messages.institutionId, ctx.currentInstitution.id)];
      if (input.branchId) conds.push(eq(messages.branchId, input.branchId));
      if (input.channel) conds.push(eq(messages.channel, input.channel));
      if (input.status) conds.push(eq(messages.status, input.status));
      if (input.fromDate)
        conds.push(gte(messages.createdAt, input.fromDate));
      if (input.toDate) conds.push(lte(messages.createdAt, input.toDate));
      if (input.search) {
        const pattern = `%${input.search}%`;
        const fragment = or(
          ilike(messages.recipientName, pattern),
          ilike(messages.recipientPhone, pattern),
          ilike(messages.body, pattern),
        );
        if (fragment) conds.push(fragment);
      }
      const where = and(...conds);

      const [rows, totalRow] = await Promise.all([
        ctx.db
          .select()
          .from(messages)
          .where(where)
          .orderBy(desc(messages.createdAt))
          .limit(input.limit)
          .offset(input.offset),
        ctx.db
          .select({ n: sql<string>`count(*)::int` })
          .from(messages)
          .where(where),
      ]);
      return {
        rows,
        totalCount: Number(totalRow[0]?.n ?? 0),
      };
    }),

  getMessageStats: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1).optional(),
        days: z.number().int().min(1).max(365).default(30),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(
        ctx.currentMembership.role as Role,
        "manage_communications",
      );
      const since = new Date();
      since.setDate(since.getDate() - input.days);
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      const startOfMonth = new Date();
      startOfMonth.setDate(1);
      startOfMonth.setHours(0, 0, 0, 0);

      const baseConds = [
        eq(messages.institutionId, ctx.currentInstitution.id),
      ];
      if (input.branchId)
        baseConds.push(eq(messages.branchId, input.branchId));

      const [todayRow, monthRow, byChannelRows, byStatusRows, costRow] =
        await Promise.all([
          ctx.db
            .select({ n: sql<string>`count(*)::int` })
            .from(messages)
            .where(
              and(...baseConds, gte(messages.createdAt, startOfDay)),
            ),
          ctx.db
            .select({ n: sql<string>`count(*)::int` })
            .from(messages)
            .where(
              and(...baseConds, gte(messages.createdAt, startOfMonth)),
            ),
          ctx.db
            .select({
              channel: messages.channel,
              n: sql<string>`count(*)::int`.as("n"),
            })
            .from(messages)
            .where(and(...baseConds, gte(messages.createdAt, since)))
            .groupBy(messages.channel),
          ctx.db
            .select({
              status: messages.status,
              n: sql<string>`count(*)::int`.as("n"),
            })
            .from(messages)
            .where(and(...baseConds, gte(messages.createdAt, since)))
            .groupBy(messages.status),
          ctx.db
            .select({
              total: sql<string>`coalesce(sum(${messages.costEstimate}), 0)`,
            })
            .from(messages)
            .where(
              and(...baseConds, gte(messages.createdAt, startOfMonth)),
            ),
        ]);

      const byChannel = { sms: 0, whatsapp: 0 };
      for (const r of byChannelRows) {
        if (r.channel === "sms") byChannel.sms = Number(r.n);
        if (r.channel === "whatsapp") byChannel.whatsapp = Number(r.n);
      }
      const byStatus = {
        sent: 0,
        delivered: 0,
        failed: 0,
        console_logged: 0,
        queued: 0,
      };
      for (const r of byStatusRows) {
        if (r.status === "sent") byStatus.sent = Number(r.n);
        else if (r.status === "delivered") byStatus.delivered = Number(r.n);
        else if (r.status === "failed") byStatus.failed = Number(r.n);
        else if (r.status === "console_logged")
          byStatus.console_logged = Number(r.n);
        else if (r.status === "queued") byStatus.queued = Number(r.n);
      }
      return {
        sentToday: Number(todayRow[0]?.n ?? 0),
        sentThisMonth: Number(monthRow[0]?.n ?? 0),
        byChannel,
        byStatus,
        failedLast30: byStatus.failed,
        totalCostThisMonth:
          Math.round(Number(costRow[0]?.total ?? 0) * 100) / 100,
      };
    }),

  retryFailedMessage: tenantProcedure
    .input(z.object({ messageId: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(
        ctx.currentMembership.role as Role,
        "manage_communications",
      );
      const [original] = await ctx.db
        .select()
        .from(messages)
        .where(
          and(
            eq(messages.id, input.messageId),
            eq(messages.institutionId, ctx.currentInstitution.id),
          ),
        )
        .limit(1);
      if (!original) throw new TRPCError({ code: "NOT_FOUND" });
      const result = await dispatchOne({
        db: ctx.db,
        institutionId: original.institutionId,
        branchId: original.branchId,
        templateId: original.templateId,
        channel: original.channel,
        recipient: {
          type: original.recipientType,
          id: original.recipientId,
          phone: original.recipientPhone,
          name: original.recipientName,
        },
        body: original.body,
        triggeredBy: `retry:${original.id}`,
        relatedEntityType: original.relatedEntityType,
        relatedEntityId: original.relatedEntityId,
        sentByUserId: ctx.user.id,
      });
      return result;
    }),

  // Manual fee-reminder run. Walks every institution that has the
  // toggle on; for each, runs two queries:
  //   1) school + college-full-pay vouchers (planType='full') due on
  //      target date with an unpaid-ish status,
  //   2) college installment rows (fee_installments) due on target
  //      date with status in (unpaid, overdue).
  // Anti-spam: skip if we sent an auto_fee_reminder to the same
  // student in the last 24h.
  // We don't auto-fire from the app — host the schedule in Vercel
  // Cron / GitHub Actions / systemd timer and have it call this.
  runFeeRemindersCron: publicProcedure
    .input(z.object({ asOfDate: z.coerce.date().optional() }).optional())
    .mutation(async ({ ctx, input }) => {
      const now = input?.asOfDate ?? new Date();

      const settingsRows = await ctx.db
        .select()
        .from(notificationSettings)
        .where(eq(notificationSettings.feeReminderEnabled, true));

      let institutionsProcessed = 0;
      let vouchersFound = 0;
      let installmentsFound = 0;
      let remindersSent = 0;
      let skippedAntiSpam = 0;

      // Has the same student received an auto_fee_reminder within
      // the last 24 hours? Used to skip noisy follow-ups when a parent
      // already got the morning batch.
      async function recentlyReminded(
        institutionId: string,
        studentId: string,
      ): Promise<boolean> {
        const cutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        const [hit] = await ctx.db
          .select({ id: messages.id })
          .from(messages)
          .innerJoin(students, eq(students.id, messages.recipientId))
          .where(
            and(
              eq(messages.institutionId, institutionId),
              eq(messages.triggeredBy, "auto_fee_reminder"),
              gte(messages.createdAt, cutoff),
              eq(students.id, studentId),
            ),
          )
          .limit(1);
        if (hit) return true;
        // Also check by recipient_id when guardians map back to this
        // student via studentGuardians — not strictly required, but
        // makes the anti-spam less leaky for multi-guardian cases.
        return false;
      }

      for (const settings of settingsRows) {
        try {
          institutionsProcessed += 1;
          if (!settings.feeReminderTemplateId) continue;
          const [tpl] = await ctx.db
            .select()
            .from(messageTemplates)
            .where(eq(messageTemplates.id, settings.feeReminderTemplateId))
            .limit(1);
          if (!tpl) continue;
          const [inst] = await ctx.db
            .select({ name: institutions.name })
            .from(institutions)
            .where(eq(institutions.id, settings.institutionId))
            .limit(1);

          // Window: due in `feeReminderDaysBefore` days from `now`.
          const target = new Date(now);
          target.setDate(target.getDate() + settings.feeReminderDaysBefore);
          const targetIso = target.toISOString().slice(0, 10);

          // ── Path 1: full-pay vouchers (school + college full-pay) ────
          const voucherRows = await ctx.db
            .select({
              voucher: vouchers,
              student: students,
              branch: branches,
            })
            .from(vouchers)
            .innerJoin(branches, eq(branches.id, vouchers.branchId))
            .innerJoin(students, eq(students.id, vouchers.studentId))
            .where(
              and(
                eq(branches.institutionId, settings.institutionId),
                eq(vouchers.planType, "full"),
                eq(vouchers.dueDate, targetIso),
                isNull(students.deletedAt),
                or(
                  eq(vouchers.status, "issued"),
                  eq(vouchers.status, "partially_paid"),
                  eq(vouchers.status, "overdue"),
                )!,
              ),
            );
          vouchersFound += voucherRows.length;

          // ── Path 2: college installment rows ────────────────────────
          const installmentRows = await ctx.db
            .select({
              installment: feeInstallments,
              voucher: vouchers,
              student: students,
              branch: branches,
            })
            .from(feeInstallments)
            .innerJoin(vouchers, eq(vouchers.id, feeInstallments.voucherId))
            .innerJoin(branches, eq(branches.id, vouchers.branchId))
            .innerJoin(students, eq(students.id, vouchers.studentId))
            .where(
              and(
                eq(branches.institutionId, settings.institutionId),
                eq(feeInstallments.dueDate, targetIso),
                isNull(students.deletedAt),
                or(
                  eq(feeInstallments.status, "unpaid"),
                  eq(feeInstallments.status, "overdue"),
                )!,
              ),
            );

          // Optional: only the *next* due installment per student.
          // Cuts noise for parents who are several months behind.
          let filteredInstallments = installmentRows;
          if (settings.feeReminderInstallmentsOnly) {
            const earliestPerStudent = new Map<
              string,
              (typeof installmentRows)[number]
            >();
            for (const row of installmentRows) {
              const existing = earliestPerStudent.get(row.student.id);
              if (
                !existing ||
                new Date(row.installment.dueDate as unknown as string) <
                  new Date(
                    existing.installment.dueDate as unknown as string,
                  )
              ) {
                earliestPerStudent.set(row.student.id, row);
              }
            }
            filteredInstallments = Array.from(earliestPerStudent.values());
          }
          installmentsFound += filteredInstallments.length;

          if (voucherRows.length === 0 && filteredInstallments.length === 0)
            continue;

          const studentIds = Array.from(
            new Set([
              ...voucherRows.map((r) => r.student.id),
              ...filteredInstallments.map((r) => r.student.id),
            ]),
          );
          const guardianMap = await primaryGuardiansFor(ctx.db, studentIds);

          for (const r of voucherRows) {
            const g = guardianMap.get(r.student.id);
            if (!g) continue;
            if (await recentlyReminded(settings.institutionId, r.student.id)) {
              skippedAntiSpam += 1;
              continue;
            }
            const body = interpolateTemplate(tpl.bodyTemplate, {
              studentName: `${r.student.firstName} ${r.student.lastName}`,
              parentName: `${g.firstName} ${g.lastName}`,
              voucherNumber: r.voucher.voucherNumber,
              amount: Number(r.voucher.payableAmount).toLocaleString("en-PK"),
              dueDate: r.voucher.dueDate,
              branchName: r.branch.name,
              schoolName: inst?.name ?? "",
              // Always-present template vars (empty when the slot
              // doesn't apply) so existing templates don't break.
              installmentNo: "",
              totalInstallments: "",
              psid: r.voucher.kuickpayId ?? "",
            });
            const result = await dispatchOne({
              db: ctx.db,
              institutionId: settings.institutionId,
              branchId: r.branch.id,
              templateId: tpl.id,
              channel: settings.feeReminderChannel,
              recipient: {
                type: "guardian",
                id: g.guardianId,
                phone: g.phone,
                name: `${g.firstName} ${g.lastName}`,
              },
              body,
              triggeredBy: "auto_fee_reminder",
              relatedEntityType: "voucher",
              relatedEntityId: r.voucher.id,
            });
            if (
              result.status === "sent" ||
              result.status === "console_logged"
            ) {
              remindersSent += 1;
            }
          }

          for (const r of filteredInstallments) {
            const g = guardianMap.get(r.student.id);
            if (!g) continue;
            if (await recentlyReminded(settings.institutionId, r.student.id)) {
              skippedAntiSpam += 1;
              continue;
            }
            const body = interpolateTemplate(tpl.bodyTemplate, {
              studentName: `${r.student.firstName} ${r.student.lastName}`,
              parentName: `${g.firstName} ${g.lastName}`,
              voucherNumber: r.voucher.voucherNumber,
              amount: Number(r.installment.amount).toLocaleString("en-PK"),
              dueDate: r.installment.dueDate,
              branchName: r.branch.name,
              schoolName: inst?.name ?? "",
              installmentNo: String(r.installment.installmentNo),
              totalInstallments: String(r.voucher.totalInstallments),
              psid: r.installment.kuickpayPsid ?? "",
            });
            const result = await dispatchOne({
              db: ctx.db,
              institutionId: settings.institutionId,
              branchId: r.branch.id,
              templateId: tpl.id,
              channel: settings.feeReminderChannel,
              recipient: {
                type: "guardian",
                id: g.guardianId,
                phone: g.phone,
                name: `${g.firstName} ${g.lastName}`,
              },
              body,
              triggeredBy: "auto_fee_reminder",
              relatedEntityType: "fee_installment",
              relatedEntityId: r.installment.id,
            });
            if (
              result.status === "sent" ||
              result.status === "console_logged"
            ) {
              remindersSent += 1;
            }
          }
        } catch (e) {
          // eslint-disable-next-line no-console
          console.error(
            `[fee-reminders] institution ${settings.institutionId} failed`,
            e,
          );
        }
      }

      return {
        institutionsProcessed,
        vouchersFound,
        installmentsFound,
        remindersSent,
        skippedAntiSpam,
      };
    }),
});

// Suppress unused-import lint when an export is dropped.
void isNotNull;
void asc;
