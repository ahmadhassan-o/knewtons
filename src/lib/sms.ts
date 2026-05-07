// Twilio SMS helper. Reads creds from env at call time so a swapped
// .env doesn't require a server restart in dev. When creds aren't
// configured we no-op the API call and return a console-logged result
// — the calling router still records the message row, so admins can
// see what would have been sent.
//
// estimateSmsCost + formatPakistaniPhone live in `sms-cost.ts` so the
// browser can import them without pulling Twilio's Node-only deps.
import twilio from "twilio";
import { env } from "@/env";

export {
  estimateSmsCost,
  formatPakistaniPhone,
} from "./sms-cost";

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
