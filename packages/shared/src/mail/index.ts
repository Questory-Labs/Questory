import { renderLayout } from "./layout";
import { notificationMail } from "./templates/notification";
import { verifyEmailMail } from "./templates/verify-email";
import type { MailTemplate, RenderedMail } from "./types";

export const MAIL_TEMPLATES = {
  notification: notificationMail,
  "verify-email": verifyEmailMail,
} as const;

export type MailTemplateId = keyof typeof MAIL_TEMPLATES;
export type MailProps<Id extends MailTemplateId> =
  (typeof MAIL_TEMPLATES)[Id] extends MailTemplate<infer Props> ? Props : never;

export function renderMail<Id extends MailTemplateId>(id: Id, props: MailProps<Id>): RenderedMail {
  const template = MAIL_TEMPLATES[id] as unknown as MailTemplate<MailProps<Id>>;
  return renderLayout(template.render(props));
}

export type { RenderedMail } from "./types";
