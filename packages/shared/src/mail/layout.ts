import { html } from "./html";
import { LOGO_PNG_BASE64 } from "./logo";
import { MAIL_THEME as t } from "./theme";
import type { MailContent, MailImage, RenderedMail } from "./types";

const LOGO_CID = "logo@questory";
const ART_CID = "art@questory";
const SUBJECT_MAX = 200;

export function renderLayout(content: MailContent): RenderedMail {
  const { preheader, art, body, footer } = content;
  const subject = content.subject.replace(/\s+/g, " ").slice(0, SUBJECT_MAX);
  const images: MailImage[] = [{ cid: LOGO_CID, type: "png", base64: LOGO_PNG_BASE64 }];
  if ("svg" in art) images.push({ cid: ART_CID, type: "svg", svg: art.svg });
  const artSrc = "svg" in art ? `cid:${ART_CID}` : art.url;
  const document = html`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<title>${subject}</title>
<style>:root{color-scheme:dark;supported-color-schemes:dark}@media (max-width:480px){.mail-pad{padding-left:24px!important;padding-right:24px!important}.mail-big{font-size:46px!important}.mail-title{font-size:26px!important}.mail-button{width:100%!important}}</style>
</head>
<body style="margin:0;padding:0;background:${t.background};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${preheader}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${t.background}" style="background:${t.background};font-family:${t.font};">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;text-align:left;">
<tr><td class="mail-pad" style="padding:20px 40px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding-right:12px;"><img src="cid:${LOGO_CID}" width="36" height="36" alt="" style="display:block;border:0;border-radius:8px;"></td><td style="font-size:17px;font-weight:600;color:${t.ink};">Questory</td></tr></table></td></tr>
<tr><td><img src="${artSrc}" width="600" alt="${art.alt}" style="display:block;width:100%;height:auto;border:0;font-size:14px;color:${t.muted};"></td></tr>
<tr><td class="mail-pad" style="padding:36px 40px;">
${body.map((block) => block.html)}
${footer.html}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
  const bodyText = body
    .map((block) => block.text)
    .filter(Boolean)
    .join("\n\n");
  return {
    subject,
    preheader,
    html: document.value,
    text: `${bodyText}\n\n--\n${footer.text}`,
    images,
  };
}
