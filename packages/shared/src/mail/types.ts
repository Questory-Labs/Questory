import type { SafeHtml } from "./html";

export type MailBlock = { html: SafeHtml; text: string };

export type MailContent = {
  subject: string;
  preheader: string;
  heading: string;
  body: MailBlock[];
  footer: MailBlock[];
};

export type MailTemplate<Props> = {
  name: string;
  samples: Record<string, Props>;
  render(props: Props): MailContent;
};

export type RenderedMail = {
  subject: string;
  preheader: string;
  html: string;
  text: string;
};
