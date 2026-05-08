// Voucher router. Generation is the core flow: pick a scope, preview
// the totals (server-side, no writes), then commit. Each voucher is one
// per (student, cycle) — re-running generate on the same cycle is a
// no-op for already-issued students. Reads need view_fees; mutations
// need manage_fees.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { router, tenantProcedure } from "../trpc";
import { branches } from "@/db/schema/branches";
import { classes, sections } from "@/db/schema/classes";
import { students } from "@/db/schema/people";
import { academicYears } from "@/db/schema/academics";
import {
  feeCategories,
  feeConcessions,
  feeStructures,
  studentConcessions,
} from "@/db/schema/fees";
import {
  vouchers,
  voucherLines,
  payments,
  feeInstallments,
} from "@/db/schema/vouchers";
import { requirePermission, type Role } from "@/lib/permissions";
import { logAction } from "@/lib/audit";
import {
  computeConcessionForLine,
  computeLineFine,
  computeVoucherTotals,
  generateVoucherNumber,
} from "@/lib/voucher-helpers";
import {
  generateInstallments,
  generateKuickpayPsid,
  type CustomScheduleRow,
  type PlanType,
} from "@/lib/installment-helpers";

const voucherStatusEnum = z.enum([
  "draft",
  "issued",
  "paid",
  "partially_paid",
  "overdue",
  "cancelled",
]);

const scopeEnum = z.enum(["all", "class", "section", "student"]);

const planTypeEnum = z.enum(["full", "monthly", "quarterly", "custom"]);

// Custom schedules sent in from the UI come pre-validated — sum must
// equal the voucher total. We re-validate server-side via
// generateInstallments() before any insert.
const customScheduleRowSchema = z.object({
  dueDate: z.coerce.date(),
  amount: z.number().positive(),
});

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
  if (!row)
    throw new TRPCError({ code: "NOT_FOUND", message: "Branch not found." });
}

async function getVoucherInTenant(
  database: typeof import("@/db").db,
  institutionId: string,
  voucherId: string,
) {
  const [row] = await database
    .select({ voucher: vouchers, branch: branches })
    .from(vouchers)
    .innerJoin(branches, eq(branches.id, vouchers.branchId))
    .where(
      and(
        eq(vouchers.id, voucherId),
        eq(branches.institutionId, institutionId),
      ),
    )
    .limit(1);
  return row ?? null;
}

async function resolveActiveYearId(
  database: typeof import("@/db").db,
  institutionId: string,
): Promise<string> {
  const [row] = await database
    .select({ id: academicYears.id })
    .from(academicYears)
    .where(
      and(
        eq(academicYears.institutionId, institutionId),
        eq(academicYears.isActive, true),
      ),
    )
    .orderBy(desc(academicYears.createdAt))
    .limit(1);
  if (!row) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "No active academic year configured.",
    });
  }
  return row.id;
}

// Resolve students that fall within the requested generation scope, all
// active enrolled students by default. Throws if scope picks
// nothing/inconsistent input.
async function resolveScopedStudents(
  database: typeof import("@/db").db,
  input: {
    branchId: string;
    scope: z.infer<typeof scopeEnum>;
    classId?: string;
    sectionId?: string;
    studentId?: string;
  },
): Promise<{ id: string; firstName: string; lastName: string; grNumber: string; classId: string | null; sectionId: string | null }[]> {
  const conditions = [
    eq(students.branchId, input.branchId),
    eq(students.admissionStatus, "enrolled"),
    // Phase J — soft-deleted students never enter the voucher scope.
    isNull(students.deletedAt),
  ];
  if (input.scope === "class") {
    if (!input.classId)
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "classId required for scope=class",
      });
    conditions.push(eq(students.currentClassId, input.classId));
  } else if (input.scope === "section") {
    if (!input.sectionId)
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "sectionId required for scope=section",
      });
    conditions.push(eq(students.currentSectionId, input.sectionId));
  } else if (input.scope === "student") {
    if (!input.studentId)
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "studentId required for scope=student",
      });
    conditions.push(eq(students.id, input.studentId));
  }

  const rows = await database
    .select({
      id: students.id,
      firstName: students.firstName,
      lastName: students.lastName,
      grNumber: students.grNumber,
      classId: students.currentClassId,
      sectionId: students.currentSectionId,
    })
    .from(students)
    .where(and(...conditions))
    .orderBy(asc(students.firstName), asc(students.lastName));
  return rows;
}

type StudentLite = {
  id: string;
  firstName: string;
  lastName: string;
  grNumber: string;
  classId: string | null;
  sectionId: string | null;
};

type PreviewLine = {
  feeCategoryId: string;
  categoryCode: string;
  categoryName: string;
  description: string;
  amount: number;
  concessionAmount: number;
  displayOrder: number;
  // Fine config carried through to commit step.
  finePerDay: number;
  fineAfterDays: number;
  fineMaxAmount: number | null;
  dueDate: Date;
};

type PreviewRow = {
  student: StudentLite;
  lines: PreviewLine[];
  totals: { total: number; concession: number; fine: number; payable: number };
  notes: string[];
};

// Build the preview payload. Pulls fee structures for each student's
// class, joins category metadata, loads each student's active
// concessions, and computes amounts. Pure read — no writes.
async function buildGenerationPreview(args: {
  database: typeof import("@/db").db;
  institutionId: string;
  branchId: string;
  cycle: string;
  issueDate: Date;
  dueDate: Date;
  scopeStudents: StudentLite[];
}): Promise<PreviewRow[]> {
  const { database, branchId, cycle, dueDate, scopeStudents } = args;
  if (scopeStudents.length === 0) return [];

  const classIds = Array.from(
    new Set(
      scopeStudents
        .map((s) => s.classId)
        .filter((v): v is string => !!v),
    ),
  );

  const studentIds = scopeStudents.map((s) => s.id);

  const yearId = await resolveActiveYearId(database, args.institutionId);

  // Fee structures + categories for every relevant class.
  const structureRows =
    classIds.length > 0
      ? await database
          .select({ structure: feeStructures, category: feeCategories })
          .from(feeStructures)
          .innerJoin(
            feeCategories,
            eq(feeCategories.id, feeStructures.feeCategoryId),
          )
          .where(
            and(
              inArray(feeStructures.classId, classIds),
              eq(feeStructures.academicYearId, yearId),
              eq(feeStructures.isActive, true),
              eq(feeCategories.isActive, true),
              eq(feeCategories.branchId, branchId),
            ),
          )
      : [];

  const structuresByClass = new Map<
    string,
    Array<{ structure: typeof feeStructures.$inferSelect; category: typeof feeCategories.$inferSelect }>
  >();
  for (const row of structureRows) {
    const arr = structuresByClass.get(row.structure.classId) ?? [];
    arr.push(row);
    structuresByClass.set(row.structure.classId, arr);
  }

  // Active concessions for these students.
  const concessionRows = await database
    .select({
      link: studentConcessions,
      concession: feeConcessions,
    })
    .from(studentConcessions)
    .innerJoin(
      feeConcessions,
      eq(feeConcessions.id, studentConcessions.concessionId),
    )
    .where(
      and(
        inArray(studentConcessions.studentId, studentIds),
        eq(studentConcessions.isActive, true),
        eq(feeConcessions.isActive, true),
        eq(feeConcessions.institutionId, args.institutionId),
      ),
    );
  const concessionsByStudent = new Map<
    string,
    Array<{
      appliesToCategories: string[];
      discountType: "percentage" | "fixed_amount";
      discountValue: number;
    }>
  >();
  for (const r of concessionRows) {
    const arr = concessionsByStudent.get(r.link.studentId) ?? [];
    arr.push({
      appliesToCategories: r.concession.appliesToCategories,
      discountType: r.concession.discountType,
      discountValue: Number(r.concession.discountValue),
    });
    concessionsByStudent.set(r.link.studentId, arr);
  }

  // Existing voucher numbers for this cycle so we don't create duplicates.
  const existingForCycle = await database
    .select({ studentId: vouchers.studentId })
    .from(vouchers)
    .where(
      and(
        eq(vouchers.branchId, branchId),
        eq(vouchers.cycle, cycle),
      ),
    );
  const existingSet = new Set(existingForCycle.map((r) => r.studentId));

  const out: PreviewRow[] = [];
  const today = new Date();
  for (const s of scopeStudents) {
    const notes: string[] = [];
    if (existingSet.has(s.id)) {
      notes.push("Already has a voucher for this cycle");
    }
    if (!s.classId) {
      out.push({
        student: s,
        lines: [],
        totals: { total: 0, concession: 0, fine: 0, payable: 0 },
        notes: [...notes, "Not assigned to a class"],
      });
      continue;
    }
    const structures = structuresByClass.get(s.classId) ?? [];
    if (structures.length === 0) {
      out.push({
        student: s,
        lines: [],
        totals: { total: 0, concession: 0, fine: 0, payable: 0 },
        notes: [...notes, "No fee structure for this class"],
      });
      continue;
    }
    const studentConcessionsList = concessionsByStudent.get(s.id) ?? [];

    const lines: PreviewLine[] = [];
    for (const row of structures) {
      const amount = Number(row.structure.amount);
      const concessionAmount = computeConcessionForLine({
        lineAmount: amount,
        categoryCode: row.category.code,
        studentConcessions: studentConcessionsList,
      });
      lines.push({
        feeCategoryId: row.category.id,
        categoryCode: row.category.code,
        categoryName: row.category.name,
        description: `${row.category.name} — ${cycle}`,
        amount,
        concessionAmount,
        displayOrder: row.category.displayOrder,
        finePerDay: Number(row.structure.finePerDay),
        fineAfterDays: row.structure.fineAfterDays,
        fineMaxAmount:
          row.structure.fineMaxAmount === null
            ? null
            : Number(row.structure.fineMaxAmount),
        dueDate,
      });
    }
    lines.sort((a, b) => a.displayOrder - b.displayOrder);

    let fine = 0;
    if (today.getTime() > dueDate.getTime()) {
      for (const l of lines) {
        fine += computeLineFine({
          finePerDay: l.finePerDay,
          fineAfterDays: l.fineAfterDays,
          fineMaxAmount: l.fineMaxAmount,
          dueDate,
          asOfDate: today,
        });
      }
    }

    const totals = computeVoucherTotals({ lines, fineAmount: fine });
    out.push({
      student: s,
      lines,
      totals: { ...totals, fine },
      notes,
    });
  }
  return out;
}

export const voucherRouter = router({
  list: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        // Single-status filter (legacy callers).
        status: voucherStatusEnum.optional(),
        // Multi-status filter — used by the school "unpaid only"
        // bucket, which expands to (issued | partially_paid | overdue).
        // Server treats `statuses` as an OR-set; if both `status` and
        // `statuses` are supplied, `statuses` wins.
        statuses: z.array(voucherStatusEnum).min(1).optional(),
        classId: z.string().min(1).optional(),
        sectionId: z.string().min(1).optional(),
        cycle: z.string().min(1).optional(),
        search: z.string().trim().min(1).max(100).optional(),
        limit: z.number().int().positive().max(200).default(50),
        offset: z.number().int().min(0).default(0),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_fees");
      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );

      const conditions = [
        eq(vouchers.branchId, input.branchId),
        // Hide vouchers belonging to soft-deleted students from the
        // active list. The vouchers themselves still exist for audit
        // and recovery; they re-appear if the student is restored.
        isNull(students.deletedAt),
      ];
      if (input.statuses && input.statuses.length > 0) {
        conditions.push(inArray(vouchers.status, input.statuses));
      } else if (input.status) {
        conditions.push(eq(vouchers.status, input.status));
      }
      if (input.cycle) conditions.push(eq(vouchers.cycle, input.cycle));
      if (input.classId)
        conditions.push(eq(students.currentClassId, input.classId));
      if (input.sectionId)
        conditions.push(eq(students.currentSectionId, input.sectionId));
      if (input.search) {
        const term = `%${input.search}%`;
        const cond = or(
          ilike(vouchers.voucherNumber, term),
          ilike(students.firstName, term),
          ilike(students.lastName, term),
          ilike(students.grNumber, term),
        );
        if (cond) conditions.push(cond);
      }

      const rows = await ctx.db
        .select({
          voucher: vouchers,
          student: students,
          class: { id: classes.id, name: classes.name },
          section: { id: sections.id, name: sections.name },
        })
        .from(vouchers)
        .innerJoin(students, eq(students.id, vouchers.studentId))
        .leftJoin(classes, eq(classes.id, students.currentClassId))
        .leftJoin(sections, eq(sections.id, students.currentSectionId))
        .where(and(...conditions))
        .orderBy(desc(vouchers.createdAt))
        .limit(input.limit)
        .offset(input.offset);

      const [{ total }] = await ctx.db
        .select({ total: sql<number>`count(*)::int` })
        .from(vouchers)
        .innerJoin(students, eq(students.id, vouchers.studentId))
        .where(and(...conditions));

      return { rows, total: Number(total), limit: input.limit, offset: input.offset };
    }),

  getById: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_fees");

      const found = await getVoucherInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      const [studentRow] = await ctx.db
        .select({
          student: students,
          class: { id: classes.id, name: classes.name },
          section: { id: sections.id, name: sections.name },
        })
        .from(students)
        .leftJoin(classes, eq(classes.id, students.currentClassId))
        .leftJoin(sections, eq(sections.id, students.currentSectionId))
        .where(eq(students.id, found.voucher.studentId))
        .limit(1);

      const lines = await ctx.db
        .select({ line: voucherLines, category: feeCategories })
        .from(voucherLines)
        .innerJoin(
          feeCategories,
          eq(feeCategories.id, voucherLines.feeCategoryId),
        )
        .where(eq(voucherLines.voucherId, input.id))
        .orderBy(asc(voucherLines.displayOrder));

      const paymentRows = await ctx.db
        .select()
        .from(payments)
        .where(eq(payments.voucherId, input.id))
        .orderBy(desc(payments.createdAt));

      const installmentRows = await ctx.db
        .select()
        .from(feeInstallments)
        .where(eq(feeInstallments.voucherId, input.id))
        .orderBy(asc(feeInstallments.installmentNo));

      return {
        voucher: found.voucher,
        branch: found.branch,
        student: studentRow ?? null,
        lines,
        payments: paymentRows,
        installments: installmentRows,
      };
    }),

  previewGeneration: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        cycle: z.string().trim().min(1).max(40),
        issueDate: z.coerce.date(),
        dueDate: z.coerce.date(),
        scope: scopeEnum,
        classId: z.string().min(1).optional(),
        sectionId: z.string().min(1).optional(),
        studentId: z.string().min(1).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_fees");
      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );

      const scopeStudents = await resolveScopedStudents(ctx.db, input);
      const rows = await buildGenerationPreview({
        database: ctx.db,
        institutionId: ctx.currentInstitution.id,
        branchId: input.branchId,
        cycle: input.cycle,
        issueDate: input.issueDate,
        dueDate: input.dueDate,
        scopeStudents,
      });
      let totalSum = 0;
      let payableSum = 0;
      for (const r of rows) {
        totalSum += r.totals.total;
        payableSum += r.totals.payable;
      }
      return { rows, totalSum, payableSum };
    }),

  generate: tenantProcedure
    .input(
      z
        .object({
          branchId: z.string().min(1),
          cycle: z.string().trim().min(1).max(40),
          issueDate: z.coerce.date(),
          dueDate: z.coerce.date(),
          scope: scopeEnum,
          classId: z.string().min(1).optional(),
          sectionId: z.string().min(1).optional(),
          studentId: z.string().min(1).optional(),
          // Optional explicit list of student IDs to generate for — comes
          // from the wizard's "uncheck rows" feature. When omitted we use
          // every student in scope.
          includeStudentIds: z.array(z.string().min(1)).optional(),
          // Plan type. 'full' is the default and required for school
          // branches; college branches may use any plan. Validated
          // against branch.type below.
          planType: planTypeEnum.default("full"),
          totalInstallments: z.number().int().min(1).max(24).default(1),
          customSchedule: z.array(customScheduleRowSchema).optional(),
          confirm: z.literal(true),
        })
        .superRefine((val, ctx) => {
          if (val.planType === "full" && val.totalInstallments !== 1) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: "Full-pay plan requires totalInstallments = 1.",
              path: ["totalInstallments"],
            });
          }
          if (
            (val.planType === "monthly" || val.planType === "quarterly") &&
            val.totalInstallments < 2
          ) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: "Pick at least 2 installments for this plan.",
              path: ["totalInstallments"],
            });
          }
          if (
            val.planType === "custom" &&
            (!val.customSchedule || val.customSchedule.length < 2)
          ) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: "Custom plan needs at least 2 schedule rows.",
              path: ["customSchedule"],
            });
          }
        }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_fees");
      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );

      // Look up branch type — schools must stick to plan='full'.
      const [branchRow] = await ctx.db
        .select({ type: branches.type, code: branches.code })
        .from(branches)
        .where(eq(branches.id, input.branchId))
        .limit(1);
      if (!branchRow) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Branch not found." });
      }
      if (branchRow.type === "school" && input.planType !== "full") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            "School branches must use a single payable voucher (planType='full'). Switch the branch to college if you need installment plans.",
        });
      }

      const scopeStudents = await resolveScopedStudents(ctx.db, input);
      const filtered =
        input.includeStudentIds && input.includeStudentIds.length > 0
          ? scopeStudents.filter((s) =>
              input.includeStudentIds!.includes(s.id),
            )
          : scopeStudents;

      const preview = await buildGenerationPreview({
        database: ctx.db,
        institutionId: ctx.currentInstitution.id,
        branchId: input.branchId,
        cycle: input.cycle,
        issueDate: input.issueDate,
        dueDate: input.dueDate,
        scopeStudents: filtered,
      });

      const result = await ctx.db.transaction(async (tx) => {
        let generated = 0;
        let skipped = 0;
        let installmentsCreated = 0;
        const errors: { studentId: string; error: string }[] = [];

        for (const row of preview) {
          if (row.notes.includes("Already has a voucher for this cycle")) {
            skipped += 1;
            continue;
          }
          if (row.lines.length === 0) {
            skipped += 1;
            continue;
          }
          try {
            const number = await generateVoucherNumber(
              tx,
              input.branchId,
              input.issueDate,
            );
            const usesInstallments = input.planType !== "full";
            // For installment plans we mint a parent-level KuickPay
            // PSID too, but actual paying happens per-installment via
            // the per-row PSID. Schools / full-pay use only the
            // voucher-level field.
            const voucherPsid = generateKuickpayPsid({
              branchCode: branchRow.code,
              voucherNumber: number,
            });
            const [created] = await tx
              .insert(vouchers)
              .values({
                branchId: input.branchId,
                studentId: row.student.id,
                voucherNumber: number,
                cycle: input.cycle,
                issueDate: input.issueDate.toISOString().slice(0, 10),
                dueDate: input.dueDate.toISOString().slice(0, 10),
                totalAmount: row.totals.total.toFixed(2),
                concessionAmount: row.totals.concession.toFixed(2),
                fineAmount: row.totals.fine.toFixed(2),
                payableAmount: row.totals.payable.toFixed(2),
                status: "issued",
                planType: input.planType,
                totalInstallments: usesInstallments
                  ? input.planType === "custom"
                    ? input.customSchedule!.length
                    : input.totalInstallments
                  : 1,
                kuickpayId: voucherPsid,
              })
              .returning();
            if (!created) {
              errors.push({
                studentId: row.student.id,
                error: "Insert failed",
              });
              continue;
            }
            for (const l of row.lines) {
              await tx.insert(voucherLines).values({
                voucherId: created.id,
                feeCategoryId: l.feeCategoryId,
                description: l.description,
                amount: l.amount.toFixed(2),
                concessionAmount: l.concessionAmount.toFixed(2),
                displayOrder: l.displayOrder,
              });
            }

            // College: fan out into installments. The voucher's
            // payable_amount is already the fully-discounted total,
            // so installments split that figure (not totalAmount).
            if (usesInstallments) {
              const drafts = generateInstallments({
                voucher: {
                  id: created.id,
                  issueDate: input.issueDate,
                  totalAmount: row.totals.payable,
                },
                planType: input.planType as Exclude<PlanType, "full">,
                count:
                  input.planType === "custom"
                    ? input.customSchedule!.length
                    : input.totalInstallments,
                customSchedule: input.customSchedule as
                  | CustomScheduleRow[]
                  | undefined,
              });
              for (const d of drafts) {
                await tx.insert(feeInstallments).values({
                  voucherId: created.id,
                  installmentNo: d.installmentNo,
                  amount: d.amount.toFixed(2),
                  dueDate: d.dueDate.toISOString().slice(0, 10),
                  status: "unpaid",
                  kuickpayPsid: generateKuickpayPsid({
                    branchCode: branchRow.code,
                    voucherNumber: number,
                    installmentNo: d.installmentNo,
                  }),
                });
                installmentsCreated += 1;
              }
            }

            generated += 1;
          } catch (e) {
            errors.push({
              studentId: row.student.id,
              error: e instanceof Error ? e.message : "Insert failed",
            });
          }
        }

        return { generated, skipped, errors, installmentsCreated };
      });

      await logAction({
        ctx,
        action: "voucher.generated",
        entityType: "voucher_batch",
        branchId: input.branchId,
        details: {
          generated: result.generated,
          skipped: result.skipped,
          errors: result.errors.length,
          planType: input.planType,
          installmentsCreated: result.installmentsCreated,
        },
      });

      if (input.planType !== "full" && result.installmentsCreated > 0) {
        await logAction({
          ctx,
          action: "voucher.installment_plan_created",
          entityType: "voucher_batch",
          branchId: input.branchId,
          details: {
            planType: input.planType,
            vouchersWithPlan: result.generated,
            installments: result.installmentsCreated,
          },
        });
      }

      return result;
    }),

  cancel: tenantProcedure
    .input(
      z.object({
        id: z.string().min(1),
        reason: z.string().trim().min(1).max(500),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_fees");

      const found = await getVoucherInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });
      if (found.voucher.status === "cancelled") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Voucher is already cancelled.",
        });
      }

      // Refuse to cancel if there are any non-reversed payments.
      const [hasPaid] = await ctx.db
        .select({ id: payments.id })
        .from(payments)
        .where(
          and(
            eq(payments.voucherId, input.id),
            eq(payments.isReversed, false),
          ),
        )
        .limit(1);
      if (hasPaid) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            "Voucher has recorded payments. Reverse them before cancelling.",
        });
      }

      const [updated] = await ctx.db
        .update(vouchers)
        .set({
          status: "cancelled",
          cancelledAt: new Date(),
          cancelledByUserId: ctx.user.id,
          cancellationReason: input.reason,
          updatedAt: new Date(),
        })
        .where(eq(vouchers.id, input.id))
        .returning();
      if (updated) {
        await logAction({
          ctx,
          action: "voucher.cancelled",
          entityType: "voucher",
          entityId: updated.id,
          entityLabel: updated.voucherNumber,
          branchId: updated.branchId,
          details: { reason: input.reason },
        });
      }
      return updated;
    }),

  // Cancel + create a fresh voucher with the current fee structure.
  // Useful when fee structure changes mid-cycle.
  regenerate: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_fees");

      const found = await getVoucherInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.id,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      const [hasPaid] = await ctx.db
        .select({ id: payments.id })
        .from(payments)
        .where(
          and(
            eq(payments.voucherId, input.id),
            eq(payments.isReversed, false),
          ),
        )
        .limit(1);
      if (hasPaid) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            "Voucher has recorded payments. Reverse them before regenerating.",
        });
      }

      const [studentRow] = await ctx.db
        .select({
          id: students.id,
          firstName: students.firstName,
          lastName: students.lastName,
          grNumber: students.grNumber,
          classId: students.currentClassId,
          sectionId: students.currentSectionId,
        })
        .from(students)
        .where(eq(students.id, found.voucher.studentId))
        .limit(1);
      if (!studentRow) throw new TRPCError({ code: "NOT_FOUND" });

      const preview = await buildGenerationPreview({
        database: ctx.db,
        institutionId: ctx.currentInstitution.id,
        branchId: found.voucher.branchId,
        cycle: found.voucher.cycle,
        issueDate: new Date(found.voucher.issueDate as unknown as string),
        dueDate: new Date(found.voucher.dueDate as unknown as string),
        scopeStudents: [studentRow],
      });
      const row = preview[0];
      if (!row || row.lines.length === 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Cannot regenerate: no fee structure available.",
        });
      }

      const result = await ctx.db.transaction(async (tx) => {
        await tx
          .update(vouchers)
          .set({
            status: "cancelled",
            cancelledAt: new Date(),
            cancelledByUserId: ctx.user.id,
            cancellationReason: "Regenerated",
            updatedAt: new Date(),
          })
          .where(eq(vouchers.id, input.id));

        const number = await generateVoucherNumber(
          tx,
          found.voucher.branchId,
          new Date(found.voucher.issueDate as unknown as string),
        );
        const [created] = await tx
          .insert(vouchers)
          .values({
            branchId: found.voucher.branchId,
            studentId: found.voucher.studentId,
            // Append a "-R" suffix to the cycle so the unique
            // (student_id, cycle) constraint doesn't fire.
            cycle: `${found.voucher.cycle}-R${Date.now().toString().slice(-4)}`,
            voucherNumber: number,
            issueDate: found.voucher.issueDate,
            dueDate: found.voucher.dueDate,
            totalAmount: row.totals.total.toFixed(2),
            concessionAmount: row.totals.concession.toFixed(2),
            fineAmount: row.totals.fine.toFixed(2),
            payableAmount: row.totals.payable.toFixed(2),
            status: "issued",
          })
          .returning();
        if (!created) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        for (const l of row.lines) {
          await tx.insert(voucherLines).values({
            voucherId: created.id,
            feeCategoryId: l.feeCategoryId,
            description: l.description,
            amount: l.amount.toFixed(2),
            concessionAmount: l.concessionAmount.toFixed(2),
            displayOrder: l.displayOrder,
          });
        }
        return created;
      });

      return result;
    }),

  // Recalculate fines on every issued / partially-paid voucher in the
  // branch as of `asOfDate`. Updates fine_amount + payable_amount and
  // promotes status to overdue when applicable. Cron-friendly: idempotent.
  recalculateFines: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        asOfDate: z.coerce.date().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_fees");
      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );

      const asOf = input.asOfDate ?? new Date();
      const candidates = await ctx.db
        .select()
        .from(vouchers)
        .where(
          and(
            eq(vouchers.branchId, input.branchId),
            inArray(vouchers.status, ["issued", "partially_paid", "overdue"]),
          ),
        );

      let updated = 0;
      await ctx.db.transaction(async (tx) => {
        for (const v of candidates) {
          const lines = await tx
            .select({
              line: voucherLines,
              structure: feeStructures,
            })
            .from(voucherLines)
            .leftJoin(
              feeStructures,
              and(
                eq(feeStructures.feeCategoryId, voucherLines.feeCategoryId),
                eq(feeStructures.classId, sql`${feeStructures.classId}`), // no-op join condition; we filter per-student class below
              ),
            )
            .where(eq(voucherLines.voucherId, v.id));

          // Pull the student's current class to look up real fine config.
          const [studentRow] = await tx
            .select({
              id: students.id,
              classId: students.currentClassId,
            })
            .from(students)
            .where(eq(students.id, v.studentId))
            .limit(1);
          if (!studentRow?.classId) continue;

          const structureLookup = await tx
            .select()
            .from(feeStructures)
            .where(
              and(
                eq(feeStructures.classId, studentRow.classId),
                inArray(
                  feeStructures.feeCategoryId,
                  lines.map((l) => l.line.feeCategoryId),
                ),
              ),
            );
          const structureByCat = new Map(
            structureLookup.map((s) => [s.feeCategoryId, s]),
          );

          let fine = 0;
          const dueDate = new Date(v.dueDate as unknown as string);
          for (const l of lines) {
            const struct = structureByCat.get(l.line.feeCategoryId);
            if (!struct) continue;
            fine += computeLineFine({
              finePerDay: Number(struct.finePerDay),
              fineAfterDays: struct.fineAfterDays,
              fineMaxAmount:
                struct.fineMaxAmount === null
                  ? null
                  : Number(struct.fineMaxAmount),
              dueDate,
              asOfDate: asOf,
            });
          }

          const total = Number(v.totalAmount);
          const concession = Number(v.concessionAmount);
          const paid = Number(v.paidAmount);
          const payable = Math.max(0, total - concession + fine);

          let nextStatus = v.status;
          if (paid >= payable && payable > 0) nextStatus = "paid";
          else if (paid > 0) nextStatus = "partially_paid";
          else if (asOf > dueDate) nextStatus = "overdue";
          else nextStatus = "issued";

          await tx
            .update(vouchers)
            .set({
              fineAmount: fine.toFixed(2),
              payableAmount: payable.toFixed(2),
              status: nextStatus,
              updatedAt: new Date(),
            })
            .where(eq(vouchers.id, v.id));
          updated += 1;
        }
      });

      return { updated };
    }),
});
