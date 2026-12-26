import { html } from "./html";
import { MAIL_THEME as t } from "./theme";
import type { MailBlock } from "./types";

export function paragraph(text: string): MailBlock {
  return {
    html: html`<p style="margin:0 0 20px;font-size:16px;line-height:1.55;color:${t.ink};white-space:pre-line;overflow-wrap:anywhere;">${text}</p>`,
    text,
  };
}

export function button(label: string, url: string, color: string = t.accent): MailBlock {
  return {
    html: html`<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 20px;"><tr><td bgcolor="${color}" style="border-radius:999px;background:${color};"><a href="${url}" style="display:inline-block;padding:12px 24px;font-size:15px;font-weight:600;line-height:20px;color:${t.background};text-decoration:none;">${label}</a></td></tr></table>`,
    text: `${label}: ${url}`,
  };
}

export function fallbackLink(url: string): MailBlock {
  return {
    html: html`<p style="margin:0;font-size:13px;line-height:1.5;color:${t.muted};">If the button does not work, open this link:<br><a href="${url}" style="color:${t.accent};word-break:break-all;">${url}</a></p>`,
    text: "",
  };
}

export function footnote(text: string, link?: { label: string; url: string }): MailBlock {
  return {
    html: html`<p style="margin:0 0 6px;font-size:13px;line-height:1.5;color:${t.muted};">${text}${
      link && html` <a href="${link.url}" style="color:${t.muted};text-decoration:underline;">${link.label}</a>`
    }</p>`,
    text: link ? `${text}\n${link.label}: ${link.url}` : text,
  };
}
