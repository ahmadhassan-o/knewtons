// Logo upload endpoint. The settings UI POSTs a multipart form with
//   - file: the image (jpg/png/webp, ≤ 2 MB)
//   - institutionId: the tenant the upload belongs to
//
// We resolve the user via Better-Auth, verify they're an active member of
// the target institution with manage_institution permission, write the
// file under /public/uploads/<institutionId>/logo-<ts>.<ext>, and hand back
// the relative URL. The caller is expected to follow up with a tRPC
// `institution.updateLogo` call to persist the URL on the institution row.
//
// We never trust the upload's MIME header alone — the magic-byte sniff
// guards against a JS file masquerading as a PNG. (Real image-process
// pipeline lands when we move uploads to S3/R2.)
import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { eq, and } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { memberships } from "@/db/schema/memberships";
import { hasPermission, type Role } from "@/lib/permissions";

const MAX_BYTES = 2 * 1024 * 1024;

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
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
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
    return NextResponse.json({ error: "Expected multipart/form-data" }, { status: 400 });
  }

  const file = form.get("file");
  const institutionId = form.get("institutionId");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing 'file' field" }, { status: 400 });
  }
  if (typeof institutionId !== "string" || !institutionId) {
    return NextResponse.json({ error: "Missing 'institutionId' field" }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "File exceeds 2 MB limit" }, { status: 413 });
  }

  // Verify membership + permission BEFORE we touch the filesystem.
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
  if (!hasPermission(m.role as Role, "manage_institution")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Read into a buffer + magic-byte sniff. Reject if the bytes don't match
  // an image we explicitly support — we don't trust file.type alone.
  const buffer = Buffer.from(await file.arrayBuffer());
  const mime = sniffImageMime(new Uint8Array(buffer.subarray(0, 16)));
  if (!mime) {
    return NextResponse.json(
      { error: "Unsupported image type. Use PNG, JPG, or WEBP." },
      { status: 415 },
    );
  }
  const ext = EXT_BY_MIME[mime];

  const dir = path.join(process.cwd(), "public", "uploads", institutionId);
  await mkdir(dir, { recursive: true });

  const filename = `logo-${Date.now()}.${ext}`;
  const fullPath = path.join(dir, filename);
  await writeFile(fullPath, buffer);

  return NextResponse.json({ url: `/uploads/${institutionId}/${filename}` });
}

// Ensure Node runtime — fs APIs aren't available on edge.
export const runtime = "nodejs";
