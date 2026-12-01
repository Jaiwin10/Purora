import "server-only";
import { env, configured } from "../env";
import { recordIntegration } from "./status";

/** Transactional email through Brevo's REST API. https://developers.brevo.com/reference/sendtransacemail */
export async function sendEmail(to: { email: string; name?: string }, subject: string, text: string, html?: string) {
  if (!configured.brevo()) return { sent: false as const, reason: "NOT_CONFIGURED" };
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": env.brevo.apiKey!, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { email: env.brevo.senderEmail, name: env.brevo.senderName },
      to: [to],
      subject,
      textContent: text,
      htmlContent: html ?? emailHtml(subject, text),
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await res.json().catch(() => ({}))) as { messageId?: string; message?: string };
  await recordIntegration("email", res.ok, res.ok ? `Sent ${json.messageId ?? ""}` : `HTTP ${res.status} ${json.message ?? ""}`);
  if (!res.ok) throw new Error(`Brevo ${res.status}: ${json.message ?? "send failed"}`);
  return { sent: true as const, id: json.messageId };
}

function esc(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}

function emailHtml(subject: string, text: string) {
  return `<!doctype html><html><body style="margin:0;background:#F4F2EA;font-family:Helvetica,Arial,sans-serif;color:#101719">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="background:#101719;padding:22px 28px;color:#82DED4;font-size:13px;letter-spacing:.24em;font-weight:700">PURORA</td></tr>
<tr><td style="padding:28px"><h1 style="font-size:22px;margin:0 0 12px">${esc(subject)}</h1>
<p style="font-size:15px;line-height:1.6;margin:0;white-space:pre-line">${esc(text)}</p></td></tr>
<tr><td style="padding:18px 28px;border-top:1px solid #eee;font-size:12px;color:#6b7378">You're receiving this because of activity on your PURORA account.</td></tr>
</table></td></tr></table></body></html>`;
}
