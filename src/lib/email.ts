import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { appBaseUrl } from "@/lib/env";
import { parseFrom } from "@/lib/sender";

type Outgoing = { id: number; kind: string; title: string; body: string | null; link: string | null; profiles: { email: string; full_name: string | null } | null };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const button = (href: string, label: string, primary = true) =>
  `<a href="${esc(href)}" style="display:inline-block;margin:4px 8px 4px 0;padding:12px 18px;border-radius:6px;font-weight:600;text-decoration:none;${
    primary ? "background:#FF4F1F;color:#000" : "background:#fff;color:#000;border:1px solid #000"
  }">${esc(label)}</a>`;

export function renderEmail(n: Pick<Outgoing, "kind" | "title" | "body" | "link">, name?: string | null) {
  const base = appBaseUrl();
  const url = n.link ? base + n.link : base;
  let actions = button(url, "Open in Pit Board");
  if (n.kind === "issue_resolved" && n.link) {
    // Links open the issue with the matching choice highlighted; the student
    // still taps once in the app, so email link scanners cannot close issues.
    const issueUrl = base + n.link.split("?")[0];
    actions = button(`${issueUrl}?confirm=yes`, "Yes, fixed") + button(`${issueUrl}?confirm=no`, "No, still a problem", false);
  }
  const html = `<!doctype html><html><body style="font-family:system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#000;background:#fff;padding:16px">
<p style="margin:0 0 12px;font-weight:700"><span style="display:inline-block;width:10px;height:10px;background:#FF4F1F;margin-right:6px"></span>Pit Board</p>
${name ? `<p>Hi ${esc(name.split(" ")[0])},</p>` : ""}
<h1 style="font-size:20px;margin:8px 0">${esc(n.title)}</h1>
${n.body ? `<p style="font-size:16px;line-height:1.5">${esc(n.body)}</p>` : ""}
<p>${actions}</p>
<p style="color:#555;font-size:13px;margin-top:24px">You raise it. We fix it. Everyone sees it. · IMF, IIFT Kolkata</p>
</body></html>`;
  const text = `${n.title}\n\n${n.body ?? ""}\n\n${url}`;
  return { html, text };
}

async function send(to: string, subject: string, html: string, text: string) {
  const from = process.env.EMAIL_FROM ?? "Pit Board <pitboard@example.com>";

  // Brevo: free plan sends from a single verified address, no domain needed.
  const brevo = process.env.BREVO_API_KEY;
  if (brevo) {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": brevo, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ sender: parseFrom(from), to: [{ email: to }], subject, htmlContent: html, textContent: text }),
    });
    if (!res.ok) console.error("[email] brevo send failed", res.status, await res.text());
    return res.ok;
  }

  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.info(`[email:dev] to=${to} subject=${subject}`);
    return true;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.EMAIL_FROM ?? "Pit Board <pitboard@example.com>", to, subject, html, text }),
  });
  if (!res.ok) console.error("[email] send failed", res.status, await res.text());
  return res.ok;
}

/** Sends queued notification emails. Rows are claimed first so two runs never double-send. */
export async function dispatchPendingEmails(limit = 50): Promise<{ sent: number; failed: number }> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return { sent: 0, failed: 0 };
  const admin = createAdminClient();
  const { data: pending } = await admin
    .from("notifications")
    .select("id")
    .eq("send_email", true)
    .is("emailed_at", null)
    .order("created_at")
    .limit(limit);
  if (!pending?.length) return { sent: 0, failed: 0 };

  const { data: claimed } = await admin
    .from("notifications")
    .update({ emailed_at: new Date().toISOString() })
    .in("id", pending.map((p) => p.id))
    .is("emailed_at", null)
    .select("id, kind, title, body, link, profiles(email, full_name)");

  let sent = 0;
  let failed = 0;
  for (const n of (claimed ?? []) as unknown as Outgoing[]) {
    if (!n.profiles?.email) continue;
    const { html, text } = renderEmail(n, n.profiles.full_name);
    const ok = await send(n.profiles.email, n.title, html, text).catch(() => false);
    if (ok) sent++;
    else {
      failed++;
      await admin.from("notifications").update({ emailed_at: null }).eq("id", n.id);
    }
  }
  return { sent, failed };
}
