// Cron-triggered fee reminders. systemd timer / Vercel cron / any HTTP
// scheduler hits this once a day:
//
//   GET /api/cron/fee-reminders
//   Authorization: Bearer <CRON_SECRET>
//
// Auth is a constant-time bearer-token compare against env.CRON_SECRET.
// If the secret is unset (e.g. dev) we return 503 so a misconfigured
// production deploy is loud rather than silent. The shared
// `runFeeReminders` helper is also used by the in-app "Run reminders
// now" button — that path goes through tRPC + tenantProcedure and is
// scoped to the caller's institution. This endpoint runs unfiltered
// across every tenant with the toggle on.
//
// Audit trail: we write one `cron.fee_reminders_completed` row per
// institution that has the toggle on (with userId / userEmail /
// userRole = null since it's a system actor), or `cron.fee_reminders_failed`
// when at least one institution errored. We never log the bearer token
// anywhere.
import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs } from "@/db/schema/audit";
import { notificationSettings } from "@/db/schema/communications";
import { env } from "@/env";
import { runFeeReminders } from "@/lib/fee-reminder-runner";

// Force the Node runtime — `node:crypto` and Drizzle's pg client need it.
export const runtime = "nodejs";
// Don't cache — every call should re-evaluate the schedule.
export const dynamic = "force-dynamic";

function bearerFromHeader(header: string | null): string | null {
  if (!header) return null;
  const m = header.match(/^Bearer\s+(.+)$/i);
  if (!m) return null;
  const token = m[1].trim();
  return token || null;
}

function constantTimeEqual(a: string, b: string): boolean {
  // Length-mismatch is itself a side-channel signal, so we still run a
  // same-length compare (on padded buffers) before returning false, to
  // keep the function's runtime roughly constant across mismatch shapes.
  const aBuf = Buffer.from(a, "utf8");
  const bBuf = Buffer.from(b, "utf8");
  if (aBuf.length !== bBuf.length) {
    const len = Math.max(aBuf.length, bBuf.length);
    const aPad = Buffer.alloc(len);
    const bPad = Buffer.alloc(len);
    aBuf.copy(aPad);
    bBuf.copy(bPad);
    timingSafeEqual(aPad, bPad);
    return false;
  }
  return timingSafeEqual(aBuf, bBuf);
}

export async function GET(req: NextRequest) {
  if (!env.CRON_SECRET) {
    return NextResponse.json(
      { error: "Cron not configured" },
      { status: 503 },
    );
  }

  const presented = bearerFromHeader(req.headers.get("authorization"));
  if (!presented || !constantTimeEqual(presented, env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const summary = await runFeeReminders({ db });

  // Per-institution audit rows. We can't write a single platform-level
  // row because audit_logs.institutionId is NOT NULL, and the operator
  // wants the cron's footprint visible inside each tenant's audit view.
  // Re-read the tenant list rather than threading IDs back from the
  // runner so the runner's return shape stays ergonomic.
  try {
    const enabled = await db
      .select({ institutionId: notificationSettings.institutionId })
      .from(notificationSettings)
      .where(eq(notificationSettings.feeReminderEnabled, true));
    if (enabled.length > 0) {
      const action =
        summary.errors.length > 0
          ? "cron.fee_reminders_failed"
          : "cron.fee_reminders_completed";
      await db.insert(auditLogs).values(
        enabled.map((row) => ({
          institutionId: row.institutionId,
          branchId: null,
          userId: null,
          userEmail: null,
          userRole: null,
          action,
          entityType: "cron",
          entityId: null,
          entityLabel: "fee_reminders",
          detailsJson: JSON.stringify({
            institutionsProcessed: summary.institutionsProcessed,
            vouchersFound: summary.vouchersFound,
            installmentsFound: summary.installmentsFound,
            remindersSent: summary.remindersSent,
            skippedAntiSpam: summary.skippedAntiSpam,
            errorCount: summary.errors.length,
          }),
          ipAddress: null,
        })),
      );
    }
  } catch (e) {
    // eslint-disable-next-line no-console
    console.error("[cron] failed to write fee-reminders audit row", e);
  }

  return NextResponse.json({
    ok: true,
    institutions: summary.institutionsProcessed,
    vouchersFound: summary.vouchersFound,
    installmentsFound: summary.installmentsFound,
    remindersSent: summary.remindersSent,
    skippedAntiSpam: summary.skippedAntiSpam,
    errors: summary.errors,
  });
}
