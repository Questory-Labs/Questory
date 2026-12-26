import { html } from "./html";
import { MAIL_THEME as t } from "./theme";
import type { MailContent, RenderedMail } from "./types";

export function renderLayout(content: MailContent): RenderedMail {
  const { subject, preheader, heading, body, footer } = content;
  const document = html`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<title>${subject}</title>
<style>:root{color-scheme:dark;supported-color-schemes:dark}@media (max-width:480px){.mail-panel{padding:28px 22px!important}}</style>
</head>
<body style="margin:0;padding:0;background:${t.background};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${preheader}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${t.background}" style="background:${t.background};font-family:${t.font};">
<tr><td align="center" style="padding:32px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;text-align:left;">
<tr><td style="padding:0 4px 18px;font-size:18px;font-weight:600;color:${t.ink};">Questory</td></tr>
<tr><td class="mail-panel" bgcolor="${t.panel}" style="padding:36px;background:${t.panel};border:1px solid ${t.line};border-radius:20px;">
<h1 style="margin:0 0 14px;font-size:24px;line-height:1.25;font-weight:600;color:${t.ink};overflow-wrap:anywhere;">${heading}</h1>
${body.map((block) => block.html)}
</td></tr>
<tr><td style="padding:20px 4px 0;">${footer.map((block) => block.html)}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
  const bodyText = [heading, ...body.map((block) => block.text)].filter(Boolean).join("\n\n");
  const footerText = footer.map((block) => block.text).filter(Boolean).join("\n\n");
  return {
    subject,
    preheader,
    html: document.value,
    text: footerText ? `${bodyText}\n\n--\n${footerText}` : bodyText,
  };
}
