// Feedback screenshot upload. The widget POSTs a multipart form with:
//   - file: the screenshot (jpg/png/webp, ≤ 5 MB)
//
// Auth: any signed-in user (no permission gate beyond having a session).
// We resolve the user via Better-Auth, magic-byte-sniff the MIME so a
// JS file can't masquerade as an image, write under
// /public/uploads/feedback/<userId>/<timestamp>-<random>.<ext>, and
// return { url }. The dialog later includes the URL in screenshotUrls
// when it submits the feedback row.
//
// Path-traversal is impossible because we never use form input as a
// path component — the user ID comes from the verified session and the
// filename is server-generated.
import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { auth } from "@/lib/auth";

const MAX_BYTES = 5 * 1024 * 1024;

const EXT_BY_MIME: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
};

function sniffImageMime(bytes: Uint8Array): string | null {
  // PNG
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return "image/png";
  }
  // JPEG
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "image/jpeg";
  }
  // WEBP — RIFF…WEBP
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

function randomToken(): string {
  // 8 hex chars is enough collision-avoidance for a per-user-per-ms
  // namespace; we bake the timestamp into the filename too.
  return Math.random().toString(16).slice(2, 10);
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
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing 'file' field" }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: "File exceeds 5 MB limit" },
      { status: 413 },
    );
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

  const userId = session.user.id;
  const dir = path.join(process.cwd(), "public", "uploads", "feedback", userId);
  await mkdir(dir, { recursive: true });

  const filename = `${Date.now()}-${randomToken()}.${ext}`;
  const fullPath = path.join(dir, filename);
  await writeFile(fullPath, buffer);

  return NextResponse.json({
    url: `/uploads/feedback/${userId}/${filename}`,
  });
}

export const runtime = "nodejs";
