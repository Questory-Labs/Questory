import type { SafeHtml } from "./html";

export type MailBlock = { html: SafeHtml; text: string };

export type MailArt = { alt: string } & ({ svg: string } | { url: string });

export type MailContent = {
  subject: string;
  preheader: string;
  art: MailArt;
  body: MailBlock[];
  footer: MailBlock;
};

export type MailTemplate<Props> = {
  name: string;
  samples: Record<string, Props>;
  render(props: Props): MailContent;
};

export type MailImage = { cid: string } & (
  | { type: "svg"; svg: string }
  | { type: "png"; base64: string }
);

export type RenderedMail = {
  subject: string;
  preheader: string;
  html: string;
  text: string;
  images: MailImage[];
};

export type NotificationMailLinks = { url: string | null; settingsUrl: string };
