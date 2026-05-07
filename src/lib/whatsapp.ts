// Twilio WhatsApp helper. Same client + console-fallback shape as
// sms.ts; the only difference is the `whatsapp:` prefix on both `from`
// and `to` numbers.
import twilio from "twilio";
import { env } from "@/env";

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

// Twilio's PK WhatsApp business pricing in 2026 hovers around USD 0.005
// per service conversation, ~Rs 1.4 at current rates. Round to Rs 1
// for the UI estimate — within ballpark and rounds favourably for
// admins comparing channels.
export function estimateWhatsAppCost(): number {
  return 1;
}
