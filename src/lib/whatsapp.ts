// Twilio WhatsApp helper. Same client + console-fallback shape as
// sms.ts; the only difference is the `whatsapp:` prefix on both `from`
// and `to` numbers.
//
// estimateWhatsAppCost lives in `sms-cost.ts` so the browser can
// import it without pulling Twilio's Node-only deps.
import twilio from "twilio";
import { env } from "@/env";

export { estimateWhatsAppCost } from "./sms-cost";

export type SendWhatsAppInput = { to: string; body: string };
export type SendWhatsAppResult = {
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

function withWhatsAppPrefix(num: string): string {
  return num.startsWith("whatsapp:") ? num : `whatsapp:${num}`;
}

export async function sendWhatsApp(
  input: SendWhatsAppInput,
): Promise<SendWhatsAppResult> {
  const c = client();
  if (!c || !env.TWILIO_WHATSAPP_FROM) {
    // eslint-disable-next-line no-console
    console.log(`[WHATSAPP:CONSOLE] to=${input.to} body=${input.body}`);
    return { providerMessageId: null, status: "console_logged" };
  }
  try {
    const msg = await c.messages.create({
      from: withWhatsAppPrefix(env.TWILIO_WHATSAPP_FROM),
      to: withWhatsAppPrefix(input.to),
      body: input.body,
    });
    return { providerMessageId: msg.sid, status: "sent" };
  } catch (e) {
    return {
      providerMessageId: null,
      status: "failed",
      errorMessage: e instanceof Error ? e.message : "Unknown send failure",
    };
  }
}

