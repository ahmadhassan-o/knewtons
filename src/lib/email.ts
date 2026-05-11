// Server-only email helper. Wraps the Resend client and renders our HTML
// templates. If the env vars aren't configured we no-op the send and
// return a sentinel "skipped" id so the calling mutation can decide
// whether to surface the manual-credentials fallback.
import { Resend } from "resend";
import { env } from "@/env";

let cached: Resend | null = null;
function client(): Resend | null {
  if (!env.RESEND_API_KEY) return null;
  if (!cached) cached = new Resend(env.RESEND_API_KEY);
  return cached;
}

export type SendEmailInput = {
  to: string;
  subject: string;
  html: string;
  text?: string;
};

export type SendEmailResult = { id: string; skipped?: boolean };

export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const c = client();
  if (!c || !env.EMAIL_FROM || !env.EMAIL_FROM_NAME) {
    return { id: "skipped:no-config", skipped: true };
  }
  const from = `${env.EMAIL_FROM_NAME} <${env.EMAIL_FROM}>`;
  const { data, error } = await c.emails.send({
    from,
    to: input.to,
    subject: input.subject,
    html: input.html,
    text: input.text,
  });
  if (error) {
    throw new Error(error.message ?? "Email delivery failed");
  }
  if (!data?.id) {
    throw new Error("Email delivery returned no id");
  }
  return { id: data.id };
}

const MOSS = "#4641BC";
const MOSS_DARK = "#3A35A0";
const OAT = "#F8F9FB";
const CHARCOAL = "#1F2937";
const MUTED = "#6B7280";
const BORDER = "#E5E7EB";

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderInviteEmail(input: {
  inviterName: string;
  institutionName: string;
  inviteeEmail: string;
  role: string;
  branchName?: string | null;
  signInUrl: string;
  tempPassword: string;
}): { subject: string; html: string; text: string } {
  const {
    inviterName,
    institutionName,
    inviteeEmail,
    role,
    branchName,
    signInUrl,
    tempPassword,
  } = input;

  const subject = `${inviterName} invited you to ${institutionName} on Knewtons`;

  const branchPhrase = branchName
    ? ` for <strong>${escapeHtml(branchName)}</strong>`
    : "";

  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background:${OAT};font-family:'Poppins','Segoe UI',Helvetica,Arial,sans-serif;color:${CHARCOAL};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${OAT};padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border:1px solid ${BORDER};border-radius:14px;overflow:hidden;">
          <tr>
            <td style="padding:24px 28px;border-bottom:1px solid ${BORDER};background:${OAT};">
              <span style="font-size:18px;font-weight:700;letter-spacing:-0.01em;color:${CHARCOAL};">Knewtons</span>
              <span style="display:inline-block;width:8px;height:8px;border-radius:9999px;background:${MOSS};margin-left:6px;vertical-align:middle;"></span>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <p style="margin:0 0 12px;font-size:16px;color:${CHARCOAL};">Hello,</p>
              <p style="margin:0 0 18px;font-size:15px;line-height:1.55;color:${CHARCOAL};">
                <strong>${escapeHtml(inviterName)}</strong> has invited you to join
                <strong>${escapeHtml(institutionName)}</strong> on Knewtons as
                <strong>${escapeHtml(role)}</strong>${branchPhrase}.
              </p>

              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0;background:${OAT};border:1px solid ${BORDER};border-radius:10px;">
                <tr>
                  <td style="padding:16px 18px;">
                    <p style="margin:0 0 4px;font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:${MUTED};">Email</p>
                    <p style="margin:0 0 14px;font-family:'Menlo','Consolas',monospace;font-size:14px;color:${CHARCOAL};word-break:break-all;">${escapeHtml(inviteeEmail)}</p>
                    <p style="margin:0 0 4px;font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:${MUTED};">Temporary password</p>
                    <p style="margin:0;font-family:'Menlo','Consolas',monospace;font-size:16px;font-weight:600;color:${CHARCOAL};">${escapeHtml(tempPassword)}</p>
                  </td>
                </tr>
              </table>

              <table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px;">
                <tr>
                  <td align="center" style="background:${MOSS};border-radius:10px;">
                    <a href="${escapeHtml(signInUrl)}" style="display:inline-block;padding:12px 22px;font-size:14px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:10px;background:${MOSS};">Sign in to Knewtons</a>
                  </td>
                </tr>
              </table>

              <p style="margin:0 0 6px;font-size:13px;line-height:1.55;color:${MUTED};">
                Sign in with this temporary password. Change it immediately after logging in.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px;border-top:1px solid ${BORDER};background:${OAT};">
              <p style="margin:0;font-size:12px;color:${MUTED};line-height:1.5;">
                If you weren't expecting this invitation, please ignore this email.<br/>
                — Team Knewtons
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text =
    `Hello,\n\n` +
    `${inviterName} has invited you to join ${institutionName} on Knewtons as ${role}` +
    `${branchName ? ` for ${branchName}` : ""}.\n\n` +
    `Email: ${inviteeEmail}\n` +
    `Temporary password: ${tempPassword}\n\n` +
    `Sign in: ${signInUrl}\n\n` +
    `Sign in with this temporary password. Change it immediately after logging in.\n\n` +
    `If you weren't expecting this invitation, please ignore this email.\n` +
    `— Team Knewtons\n`;

  // suppress unused var lint for MOSS_DARK (kept for parity if hover styles reintroduced)
  void MOSS_DARK;

  return { subject, html, text };
}
