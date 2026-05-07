// Twilio SMS helper. Reads creds from env at call time so a swapped
// .env doesn't require a server restart in dev. When creds aren't
// configured we no-op the API call and return a console-logged result
// — the calling router still records the message row, so admins can
// see what would have been sent.
import twilio from "twilio";
import { env } from "@/env";

export type SendSmsInput = { to: string; body: string };
export type SendSmsResult = {
  providerMessageId: string | null;
  status: "sent" | "failed" | "console_logged";
  errorMessage?: string;
};

let cached: ReturnType<typeof twilio> | null = null;
function client(): ReturnType<typeof twilio> | null {
  if (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN) return null;
  if (!cached)
    cached = twilio(env.TWILIO_ACCOUNT_SID, env.TWILIO_AUTH_TOKEN);
  return cached;
}

export async function sendSms(input: SendSmsInput): Promise<SendSmsResult> {
  const c = client();
  if (!c || !env.TWILIO_FROM_NUMBER) {
    // eslint-disable-next-line no-console
    console.log(`[SMS:CONSOLE] to=${input.to} body=${input.body}`);
    return { providerMessageId: null, status: "console_logged" };
  }
  try {
    const msg = await c.messages.create({
      from: env.TWILIO_FROM_NUMBER,
      to: input.to,
      body: input.body,
    });
    return {
      providerMessageId: msg.sid,
      status: "sent",
    };
  } catch (e) {
    return {
      providerMessageId: null,
      status: "failed",
      errorMessage: e instanceof Error ? e.message : "Unknown send failure",
    };
  }
}

// Pakistani SMS pricing — ~Rs 2.5 per 160-char segment (rough public
// wholesale rate as of mid-2026; tenants can override by editing the
// row's cost_estimate later). 160 chars is the standard GSM-7 segment;
// Unicode bodies use 70-char segments, so we conservatively round.
export function estimateSmsCost(body: string): number {
  const isUnicode = /[^\x00-\x7F]/.test(body);
  const segmentLength = isUnicode ? 70 : 160;
  const segments = Math.max(1, Math.ceil(body.length / segmentLength));
  return Math.round(segments * 2.5 * 100) / 100;
}

// Normalize Pakistani phone numbers to E.164. Examples we accept:
//   03001234567       → +923001234567
//   0300-123-4567     → +923001234567
//   +92 300 1234567   → +923001234567
//   923001234567      → +923001234567
//   +923001234567     → +923001234567
// Anything else passes through unchanged so the operator sees the
// raw value in the log + the provider can return its own validation
// error.
export function formatPakistaniPhone(phone: string): string {
  const stripped = phone.trim().replace(/[\s\-.()]/g, "");
  if (!stripped) return "";
  if (stripped.startsWith("+")) return stripped;
  if (stripped.startsWith("00")) return `+${stripped.slice(2)}`;
  if (stripped.startsWith("92")) return `+${stripped}`;
  if (stripped.startsWith("0")) return `+92${stripped.slice(1)}`;
  if (/^\d{10}$/.test(stripped)) return `+92${stripped}`;
  return stripped;
}
