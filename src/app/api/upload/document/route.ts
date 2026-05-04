// Document upload endpoint. The People-module UI POSTs a multipart form
// with:
//   - file: the document (jpg/png/webp/heic image OR pdf, ≤ 5 MB)
//   - entityType: one of student | staff | guardian | inquiry
//   - entityId: the row this document hangs off
//
// We resolve the user via Better-Auth, verify they're an active member
// of the entity's institution with manage_students permission, write the
// file under /public/uploads/documents/<institutionId>/<id>.<ext>, and
// return { url, mimeType, sizeBytes }. The caller follows up with
// trpc.document.recordUpload to persist the metadata row. This split
// keeps the tRPC mutation JSON-shaped while letting us stream binary
// here.
//
// Magic-byte sniffing matches the logo upload route — we never trust the
// MIME header alone. Path-traversal is prevented by writing under a
// fixed base directory + cuid filename and never using user input as a
// path component.
import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { eq, and } from "drizzle-orm";
import { createId } from "@paralleldrive/cuid2";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { branches } from "@/db/schema/branches";
import { memberships } from "@/db/schema/memberships";
import {
  students,
  staff,
  guardians,
  admissionInquiries,
} from "@/db/schema/people";
import { hasPermission, type Role } from "@/lib/permissions";

const MAX_BYTES = 5 * 1024 * 1024;

const EXT_BY_MIME: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "image/heic": "heic",
  "application/pdf": "pdf",
};

function sniffMime(bytes: Uint8Array): string | null {
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return "image/png";
  }
  // JPEG: FF D8 FF
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "image/jpeg";
  }
  // WEBP: "RIFF" .. "WEBP"
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  // HEIC: bytes 4..11 contain "ftypheic" or "ftyphei" / "ftypmif1" etc.
  if (
    bytes.length >= 12 &&
    bytes[4] === 0x66 && // f
    bytes[5] === 0x74 && // t
    bytes[6] === 0x79 && // y
    bytes[7] === 0x70
  ) {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    if (
      brand === "heic" ||
      brand === "heix" ||
      brand === "hevc" ||
      brand === "mif1" ||
      brand === "msf1"
    ) {
      return "image/heic";
    }
  }
  // PDF: %PDF (25 50 44 46)
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46
  ) {
    return "application/pdf";
  }
  return null;
}

// Resolve the institution that owns this entity. Each entity-type has
// its own table, so the check is per-branch on student/inquiry and
// per-institution on staff/guardian. Returns the institutionId or null
// if the entity doesn't exist.
async function resolveInstitutionForEntity(
  entityType: string,
  entityId: string,
): Promise<string | null> {
  if (entityType === "student") {
    const [row] = await db
      .select({ institutionId: branches.institutionId })
      .from(students)
      .innerJoin(branches, eq(branches.id, students.branchId))
      .where(eq(students.id, entityId))
      .limit(1);
    return row?.institutionId ?? null;
  }
  if (entityType === "staff") {
    const [row] = await db
      .select({ institutionId: staff.institutionId })
      .from(staff)
      .where(eq(staff.id, entityId))
      .limit(1);
    return row?.institutionId ?? null;
  }
  if (entityType === "guardian") {
    const [row] = await db
      .select({ institutionId: guardians.institutionId })
      .from(guardians)
      .where(eq(guardians.id, entityId))
      .limit(1);
    return row?.institutionId ?? null;
  }
  if (entityType === "inquiry") {
    const [row] = await db
      .select({ institutionId: branches.institutionId })
      .from(admissionInquiries)
      .innerJoin(branches, eq(branches.id, admissionInquiries.branchId))
      .where(eq(admissionInquiries.id, entityId))
      .limit(1);
    return row?.institutionId ?? null;
  }
  return null;
}

export async function POST(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const form = await req.formData().catch(() => null);
  if (!form) {
    return NextResponse.json(
      { error: "Expected multipart/form-data" },
      { status: 400 },
    );
  }

  const file = form.get("file");
  const entityType = form.get("entityType");
  const entityId = form.get("entityId");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing 'file' field" }, { status: 400 });
  }
  if (
    typeof entityType !== "string" ||
    !["student", "staff", "guardian", "inquiry"].includes(entityType)
  ) {
    return NextResponse.json(
      { error: "Invalid 'entityType' field" },
      { status: 400 },
    );
  }
  if (typeof entityId !== "string" || !entityId) {
    return NextResponse.json(
      { error: "Missing 'entityId' field" },
      { status: 400 },
    );
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: "File exceeds 5 MB limit" },
      { status: 413 },
    );
  }

  const institutionId = await resolveInstitutionForEntity(entityType, entityId);
  if (!institutionId) {
    return NextResponse.json({ error: "Entity not found" }, { status: 404 });
  }

  const [m] = await db
    .select({ role: memberships.role })
    .from(memberships)
    .where(
      and(
        eq(memberships.userId, session.user.id),
        eq(memberships.institutionId, institutionId),
        eq(memberships.isActive, true),
      ),
    )
    .limit(1);
  if (!m) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!hasPermission(m.role as Role, "manage_students")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const mime = sniffMime(new Uint8Array(buffer.subarray(0, 16)));
  if (!mime) {
    return NextResponse.json(
      { error: "Unsupported file type. Use PNG, JPG, WEBP, HEIC, or PDF." },
      { status: 415 },
    );
  }
  const ext = EXT_BY_MIME[mime];

  const documentId = createId();
  const dir = path.join(
    process.cwd(),
    "public",
    "uploads",
    "documents",
    institutionId,
  );
  await mkdir(dir, { recursive: true });

  const filename = `${documentId}.${ext}`;
  const fullPath = path.join(dir, filename);
  await writeFile(fullPath, buffer);

  return NextResponse.json({
    url: `/uploads/documents/${institutionId}/${filename}`,
    mimeType: mime,
    sizeBytes: buffer.length,
  });
}

// Ensure Node runtime — fs APIs aren't available on edge.
export const runtime = "nodejs";
