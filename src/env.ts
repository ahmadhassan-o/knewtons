// Runtime-validated environment variables. Import from here instead of process.env
// so a missing/malformed value surfaces at boot rather than at the call site.
import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().url(),
  BETTER_AUTH_SECRET: z.string().min(1),
  BETTER_AUTH_URL: z.string().url(),
  APP_URL: z.string().url(),
  ROOT_DOMAIN: z.string().min(1),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  RESEND_API_KEY: z.string().min(1).optional(),
  EMAIL_FROM: z.string().email().optional(),
  EMAIL_FROM_NAME: z.string().min(1).optional(),
  TWILIO_ACCOUNT_SID: z.string().optional(),
  TWILIO_AUTH_TOKEN: z.string().optional(),
  TWILIO_FROM_NUMBER: z.string().optional(),
  TWILIO_WHATSAPP_FROM: z.string().optional(),
  // Shared secret for HTTP cron endpoints. Required in production for
  // /api/cron/* to respond — leaving it unset disables the cron path
  // (the endpoint returns 503). Min 32 chars so a careless deploy can't
  // ship a guessable token. Manual "Run reminders now" still works in
  // the UI because it goes through tRPC + tenant auth, not this route.
  CRON_SECRET: z.string().min(32).optional(),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  console.error("❌ Invalid environment variables:", z.treeifyError(parsed.error));
  throw new Error("Invalid environment variables. See .env.local.example.");
}

export const env = parsed.data;

// Twilio is optional; if creds aren't configured we fall back to a
// console.log path. Surface the choice once at boot so deploy logs
// make the mode obvious.
if (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN) {
  console.warn(
    "[knewton] Twilio creds missing — SMS / WhatsApp will console-log instead of sending.",
  );
}

if (env.NODE_ENV === "production" && !env.CRON_SECRET) {
  console.warn(
    "[knewton] CRON_SECRET missing — auto-reminders disabled until set.",
  );
}
