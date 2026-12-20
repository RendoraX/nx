// Shared email layout. Table-based with inline styles so it renders the same in Gmail, Outlook and
// phone mail apps. Every value placed in the HTML goes through esc().

import { brandName } from "../config/service";

const GREEN = "#1F5E3B";
const GREEN_DARK = "#16442A";
const CREAM = "#F7F4EE";
const TEXT = "#1F2933";
const MUTED = "#6B7280";

export function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function siteUrl(): string {
  return (process.env.WEB_APP_URL || "http://localhost:3000").replace(/\/$/, "");
}

export function button(label: string, href: string): string {
  return `
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:28px auto;">
    <tr><td align="center" bgcolor="${GREEN}" style="border-radius:10px;">
      <a href="${esc(href)}" target="_blank"
         style="display:inline-block;padding:14px 34px;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:10px;background:${GREEN};">
        ${esc(label)}
      </a>
    </td></tr>
  </table>`;
}

export function codeBox(code: string): string {
  return `
  <div style="margin:28px auto;text-align:center;">
    <div style="display:inline-block;padding:16px 28px;background:${CREAM};border:1px dashed ${GREEN};border-radius:12px;
                font-family:'Courier New',Courier,monospace;font-size:34px;font-weight:bold;letter-spacing:10px;color:${GREEN_DARK};">
      ${esc(code)}
    </div>
  </div>`;
}

export function paragraph(html: string): string {
  return `<p style="margin:0 0 16px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.65;color:${TEXT};">${html}</p>`;
}

export function note(html: string): string {
  return `<p style="margin:0 0 10px;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.6;color:${MUTED};">${html}</p>`;
}

export function layout(opts: { preheader: string; title: string; body: string }): string {
  const year = new Date().getFullYear();
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>${esc(opts.title)}</title>
</head>
<body style="margin:0;padding:0;background:${CREAM};">
  <span style="display:none!important;visibility:hidden;opacity:0;height:0;width:0;overflow:hidden;">${esc(opts.preheader)}</span>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${CREAM};">
    <tr><td align="center" style="padding:32px 12px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
             style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #E8E2D6;">
        <tr><td style="background:${GREEN};padding:26px 32px;text-align:center;">
          <div style="font-family:Georgia,'Times New Roman',serif;font-size:22px;color:#ffffff;letter-spacing:0.5px;">${esc(brandName)}</div>
          <div style="font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#CFE3D6;letter-spacing:2px;text-transform:uppercase;margin-top:6px;">Pure Ayurveda, delivered</div>
        </td></tr>
        <tr><td style="padding:36px 32px 12px;">
          <h1 style="margin:0 0 20px;font-family:Georgia,'Times New Roman',serif;font-size:24px;font-weight:normal;color:${GREEN_DARK};">${esc(opts.title)}</h1>
          ${opts.body}
        </td></tr>
        <tr><td style="padding:20px 32px 28px;border-top:1px solid #EFEAE0;">
          ${note(`Need help? Just reply to this email and our team will get back to you.`)}
          ${note(`<a href="${esc(siteUrl())}" style="color:${GREEN};text-decoration:none;">${esc(siteUrl().replace(/^https?:\/\//, ""))}</a> &middot; &copy; ${year} ${esc(brandName)}`)}
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

/** Plain-text twin of an email: improves deliverability and works in text-only clients. */
export function textVersion(lines: string[]): string {
  return [...lines, "", `— ${brandName}`, siteUrl()].join("\n");
}
