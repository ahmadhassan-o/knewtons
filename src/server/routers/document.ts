// Document router. The actual upload happens at /api/upload/document
// (multipart, see src/app/api/upload/document/route.ts). After the route
// writes the file to /public/uploads/documents/<institutionId>/<id>.<ext>
// the client calls document.recordUpload to persist the metadata. This
// split keeps tRPC mutations small + JSON-friendly while letting the
// upload route stream the file.
//
// Reads + mutations both gated by view_students / manage_students — the
// people module is a unit, and a document attached to a student should
// follow the same access policy.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, desc, eq } from "drizzle-orm";
import path from "node:path";
import { unlink } from "node:fs/promises";
import { router, tenantProcedure } from "../trpc";
import { branches } from "@/db/schema/branches";
import {
  documents,
  students,
  staff,
  guardians,
  admissionInquiries,
} from "@/db/schema/people";
import { requirePermission, type Role } from "@/lib/permissions";

const entityTypeEnum = z.enum(["student", "staff", "guardian", "inquiry"]);
const categoryEnum = z.enum([
  "identification",
  "academic",
  "medical",
  "legal",
  "other",
]);

// Belt-and-braces: confirm the entity exists in the current institution
// before we hand back its document list or attach a new one. Each entity
// type has its own joining path because they don't share a base table.
async function ensureEntityInTenant(
  database: typeof import("@/db").db,
  institutionId: string,
  entityType: z.infer<typeof entityTypeEnum>,
  entityId: string,
): Promise<void> {
  if (entityType === "student") {
    const [row] = await database
      .select({ id: students.id })
      .from(students)
      .innerJoin(branches, eq(branches.id, students.branchId))
      .where(
        and(
          eq(students.id, entityId),
          eq(branches.institutionId, institutionId),
        ),
      )
      .limit(1);
    if (!row) throw new TRPCError({ code: "NOT_FOUND" });
    return;
  }
  if (entityType === "staff") {
    const [row] = await database
      .select({ id: staff.id })
      .from(staff)
      .where(and(eq(staff.id, entityId), eq(staff.institutionId, institutionId)))
      .limit(1);
    if (!row) throw new TRPCError({ code: "NOT_FOUND" });
    return;
  }
  if (entityType === "guardian") {
    const [row] = await database
      .select({ id: guardians.id })
      .from(guardians)
      .where(
        and(
          eq(guardians.id, entityId),
          eq(guardians.institutionId, institutionId),
        ),
      )
      .limit(1);
    if (!row) throw new TRPCError({ code: "NOT_FOUND" });
    return;
  }
  // inquiry
  const [row] = await database
    .select({ id: admissionInquiries.id })
    .from(admissionInquiries)
    .innerJoin(branches, eq(branches.id, admissionInquiries.branchId))
    .where(
      and(
        eq(admissionInquiries.id, entityId),
        eq(branches.institutionId, institutionId),
      ),
    )
    .limit(1);
  if (!row) throw new TRPCError({ code: "NOT_FOUND" });
}

export const documentRouter = router({
  listForEntity: tenantProcedure
    .input(
      z.object({
        entityType: entityTypeEnum,
        entityId: z.string().min(1),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_students");

      await ensureEntityInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.entityType,
        input.entityId,
      );

      return ctx.db
        .select()
        .from(documents)
        .where(
          and(
            eq(documents.entityType, input.entityType),
            eq(documents.entityId, input.entityId),
          ),
        )
        .orderBy(desc(documents.createdAt));
    }),

  recordUpload: tenantProcedure
    .input(
      z.object({
        entityType: entityTypeEnum,
        entityId: z.string().min(1),
        name: z.string().trim().min(1).max(160),
        category: categoryEnum,
        // The upload route returns a relative URL under /uploads/documents/.
        // We reject anything that doesn't sit under that prefix to make
        // path-traversal attempts (e.g. ../../etc/passwd) impossible.
        fileUrl: z
          .string()
          .min(1)
          .max(500)
          .refine(
            (v) => v.startsWith("/uploads/documents/"),
            "fileUrl must start with /uploads/documents/",
          ),
        mimeType: z.string().trim().min(1).max(100),
        fileSizeBytes: z.number().int().positive().max(20 * 1024 * 1024),
        notes: z.string().trim().max(1000).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");

      await ensureEntityInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.entityType,
        input.entityId,
      );

      const [created] = await ctx.db
        .insert(documents)
        .values({
          entityType: input.entityType,
          entityId: input.entityId,
          name: input.name,
          category: input.category,
          fileUrl: input.fileUrl,
          mimeType: input.mimeType,
          fileSizeBytes: input.fileSizeBytes,
          uploadedByUserId: ctx.user.id,
          notes: input.notes ?? null,
        })
        .returning();
      return created;
    }),

  delete: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_students");

      const [doc] = await ctx.db
        .select()
        .from(documents)
        .where(eq(documents.id, input.id))
        .limit(1);
      if (!doc) throw new TRPCError({ code: "NOT_FOUND" });

      // Tenant check: the document's entity must live in this
      // institution. ensureEntityInTenant throws NOT_FOUND if not.
      await ensureEntityInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        doc.entityType,
        doc.entityId,
      );

      await ctx.db.delete(documents).where(eq(documents.id, input.id));

      // Best-effort filesystem cleanup. Failures are swallowed: the row
      // is already gone and an orphaned file under /public/uploads is
      // harmless if rare. (When uploads move to S3/R2 this becomes a
      // delete-object call and we'll surface failures.)
      if (doc.fileUrl.startsWith("/uploads/documents/")) {
        const relative = doc.fileUrl.replace(/^\//, "");
        const fullPath = path.join(process.cwd(), "public", relative);
        await unlink(fullPath).catch(() => {});
      }

      return { ok: true };
    }),
});
