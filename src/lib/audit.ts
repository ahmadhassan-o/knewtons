// Audit logger. Call after a successful mutation; never lets an audit
// failure surface to the caller — log to console and move on. Snapshots
// user email + role so deletions don't erase history.
import { headers } from "next/headers";
import { auditLogs } from "@/db/schema/audit";
import type { Context } from "@/server/context";

type LogActionInput = {
  ctx: Context & {
    currentInstitution: NonNullable<Context["currentInstitution"]>;
    currentMembership: NonNullable<Context["currentMembership"]>;
    user: NonNullable<Context["user"]>;
  };
  action: string;
  entityType?: string | null;
  entityId?: string | null;
  entityLabel?: string | null;
  branchId?: string | null;
  details?: unknown;
};

async function ipFromHeaders(): Promise<string | null> {
  try {
    const h = await headers();
    const forwarded = h.get("x-forwarded-for");
    if (forwarded) {
      // x-forwarded-for can be a comma list — first entry is the client.
      return forwarded.split(",")[0]?.trim() || null;
    }
    return h.get("x-real-ip") ?? null;
  } catch {
    return null;
  }
}

export async function logAction(input: LogActionInput): Promise<void> {
  try {
    const ip = await ipFromHeaders();
    const branchId =
      input.branchId !== undefined
        ? input.branchId
        : input.ctx.currentMembership.branchId ?? null;

    await input.ctx.db.insert(auditLogs).values({
      institutionId: input.ctx.currentInstitution.id,
      branchId,
      userId: input.ctx.user.id,
      userEmail: input.ctx.user.email ?? null,
      userRole: input.ctx.currentMembership.role,
      action: input.action,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      entityLabel: input.entityLabel ?? null,
      detailsJson:
        input.details !== undefined ? JSON.stringify(input.details) : null,
      ipAddress: ip,
    });
  } catch (e) {
    // eslint-disable-next-line no-console
    console.error("[audit] failed to write audit log", e);
  }
}
