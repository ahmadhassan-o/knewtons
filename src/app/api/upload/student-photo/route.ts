// Student photo upload endpoint. The student form POSTs a multipart
// form with:
//   - file: PNG / JPG / WEBP image, ≤ 1 MB
//   - studentId: the student row the photo belongs to
//
// We resolve the user via Better-Auth, verify they're an active member
// of the student's institution with manage_students permission, write
// the file under /public/uploads/students/<branchId>/<studentId>-<ts>.<ext>,
// and return { url, filename }. The caller follows up with
// trpc.student.updatePhoto to persist the URL on the student row.
//
// Magic-byte sniffing matches the logo / document upload routes — we
// never trust the MIME header alone. SVG is explicitly NOT accepted
// (XSS vector), same as logo upload. Hard 1 MB cap because Pakistani
// phone cameras default to 4–8 MB JPEGs and reception would otherwise
// fill the disk inside a week.
import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { eq, and } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { branches } from "@/db/schema/branches";
import { memberships } from "@/db/schema/memberships";
import { students } from "@/db/schema/people";
import { hasPermission, type Role } from "@/lib/permissions";

const MAX_BYTES = 1 * 1024 * 1024;

const EXT_BY_MIME: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
};

function sniffImageMime(bytes: Uint8Array): string | null {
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
  const studentId = form.get("studentId");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing 'file' field" }, { status: 400 });
  }
  if (typeof studentId !== "string" || !studentId) {
    return NextResponse.json(
      { error: "Missing 'studentId' field" },
      { status: 400 },
    );
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: "Photo exceeds the 1 MB limit." },
      { status: 413 },
    );
  }

  // Resolve the student's branch + institution so we can permission-check
  // the calling user against the right tenant.
  const [row] = await db
    .select({
      branchId: students.branchId,
      institutionId: branches.institutionId,
    })
    .from(students)
    .innerJoin(branches, eq(branches.id, students.branchId))
    .where(eq(students.id, studentId))
    .limit(1);
  if (!row) {
    return NextResponse.json({ error: "Student not found" }, { status: 404 });
  }

  const [m] = await db
    .select({ role: memberships.role })
    .from(memberships)
    .where(
      and(
        eq(memberships.userId, session.user.id),
        eq(memberships.institutionId, row.institutionId),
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
  const mime = sniffImageMime(new Uint8Array(buffer.subarray(0, 16)));
  if (!mime) {
    return NextResponse.json(
      { error: "Unsupported image type. Use PNG, JPG, or WEBP." },
      { status: 415 },
    );
  }
  const ext = EXT_BY_MIME[mime];

  const dir = path.join(
    process.cwd(),
    "public",
    "uploads",
    "students",
    row.branchId,
  );
  await mkdir(dir, { recursive: true });

  const filename = `${studentId}-${Date.now()}.${ext}`;
  const fullPath = path.join(dir, filename);
  await writeFile(fullPath, buffer);

  return NextResponse.json({
    url: `/uploads/students/${row.branchId}/${filename}`,
    filename,
  });
}

// Ensure Node runtime — fs APIs aren't available on edge.
export const runtime = "nodejs";
