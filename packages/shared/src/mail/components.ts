import { NOTIFICATION_TYPE_LABELS, type NotificationType } from "../notifications";
import { html } from "./html";
import { MAIL_THEME as t } from "./theme";
import type { MailArt, MailBlock } from "./types";

export function title(text: string): MailBlock {
  return {
    html: html`<h1 class="mail-title" style="margin:0 0 12px;font-size:30px;line-height:1.2;font-weight:600;letter-spacing:-0.01em;color:${t.ink};overflow-wrap:anywhere;">${text}</h1>`,
    text,
  };
}

export function big(text: string, color: string, tag: "h1" | "p" = "p"): MailBlock {
  const style = `margin:0 0 14px;font-size:64px;line-height:1.05;font-weight:700;letter-spacing:-0.03em;color:${color};overflow-wrap:anywhere;`;
  return {
    html:
      tag === "h1"
        ? html`<h1 class="mail-big" style="${style}">${text}</h1>`
        : html`<p class="mail-big" style="${style}">${text}</p>`,
    text,
  };
}

export function paragraph(text: string): MailBlock {
  return {
    html: html`<p style="margin:0 0 28px;font-size:16px;line-height:1.55;color:${t.ink};white-space:pre-line;overflow-wrap:anywhere;">${text}</p>`,
    text,
  };
}

export function quote(text: string): MailBlock {
  return {
    html: html`<blockquote style="margin:0 0 28px;font-size:20px;line-height:1.45;color:${t.ink};white-space:pre-line;overflow-wrap:anywhere;">“${text}”</blockquote>`,
    text: `“${text}”`,
  };
}

export function rows(items: [label: string, value: string][]): MailBlock {
  return {
    html: html`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 28px;border-bottom:1px solid ${t.line};">${items.map(
      ([label, value]) =>
        html`<tr><td style="padding:12px 16px 12px 0;border-top:1px solid ${t.line};font-size:15px;line-height:1.4;color:${t.muted};">${label}</td><td align="right" style="padding:12px 0;border-top:1px solid ${t.line};font-size:15px;line-height:1.4;font-weight:600;color:${t.ink};text-align:right;overflow-wrap:anywhere;">${value}</td></tr>`,
    )}</table>`,
    text: items.map(([label, value]) => `${label}: ${value}`).join("\n"),
  };
}

export function button(label: string, url: string | null, color: string = t.accent): MailBlock[] {
  if (!url) return [];
  return [
    {
      html: html`<table role="presentation" class="mail-button" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto 28px;"><tr><td align="center" bgcolor="${color}" style="border-radius:8px;background:${color};"><a href="${url}" style="display:block;padding:14px 24px;font-size:16px;font-weight:600;line-height:20px;color:${t.onButton};text-decoration:none;">${label}</a></td></tr></table>`,
      text: `${label}: ${url}`,
    },
  ];
}

export function fallbackLink(url: string): MailBlock {
  return {
    html: html`<p style="margin:0 0 28px;font-size:14px;line-height:1.5;color:${t.muted};">This link works for 24 hours. If the button doesn't open, paste this into your browser:<br><a href="${url}" style="color:${t.accent};word-break:break-all;">${url}</a></p>`,
    text: "This link works for 24 hours.",
  };
}

export function footer(text: string, settingsUrl?: string): MailBlock {
  return {
    html: html`<p style="margin:0;padding-top:20px;border-top:1px solid ${t.line};font-size:14px;line-height:1.5;color:${t.muted};">${text}${
      settingsUrl &&
      html` <a href="${settingsUrl}" style="color:${t.muted};text-decoration:underline;white-space:nowrap;">Email settings</a>`
    }</p>`,
    text: settingsUrl ? `${text}\nEmail settings: ${settingsUrl}` : text,
  };
}

export const typeFooter = (type: NotificationType, settingsUrl: string): MailBlock =>
  footer(
    `You get this because “${NOTIFICATION_TYPE_LABELS[type]}” is turned on for this address.`,
    settingsUrl,
  );

export function gameArt(imageUrl: string | null, name: string, fallbackSvg: () => string): MailArt {
  return imageUrl?.startsWith("https://")
    ? { url: imageUrl, alt: name }
    : { svg: fallbackSvg(), alt: "" };
}
