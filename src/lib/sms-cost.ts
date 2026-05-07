// Pure-client cost + phone-format helpers. Split out from sms.ts so
// browser code can import them without pulling Twilio's Node-only
// dependencies.

// ~Rs 2.5 per 160-char GSM-7 segment (Pakistani wholesale rate). Unicode
// bodies use 70-char segments — round up.
export function estimateSmsCost(body: string): number {
  const isUnicode = /[^\x00-\x7F]/.test(body);
  const segmentLength = isUnicode ? 70 : 160;
  const segments = Math.max(1, Math.ceil(body.length / segmentLength));
  return Math.round(segments * 2.5 * 100) / 100;
}

// Twilio PK WhatsApp business pricing in 2026 hovers around USD 0.005
// per service conversation, ~Rs 1.4. Round to Rs 1 for the UI estimate.
export function estimateWhatsAppCost(): number {
  return 1;
}

// Normalize Pakistani phone numbers to E.164. We accept the formats
// admins commonly type or paste:
//   03001234567       → +923001234567
//   0300-123-4567     → +923001234567
//   +92 300 1234567   → +923001234567
//   923001234567      → +923001234567
//   +923001234567     → +923001234567
// Anything else passes through unchanged.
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
