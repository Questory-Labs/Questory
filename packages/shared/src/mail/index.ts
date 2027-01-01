import { renderLayout } from "./layout";
import { dealMail } from "./templates/deal";
import {
  friendAcceptedMail,
  friendNewGameMail,
  friendRecommendationMail,
  friendRequestMail,
} from "./templates/friends";
import { goalCompletedMail } from "./templates/goal-completed";
import { monthlyRecapMail } from "./templates/monthly-recap";
import { notificationMail } from "./templates/notification";
import { syncFailedMail } from "./templates/sync-failed";
import { verifyEmailMail } from "./templates/verify-email";
import type { MailTemplate, NotificationMailLinks, RenderedMail } from "./types";

const NOTIFICATION_MAILS = {
  "monthly-recap": monthlyRecapMail,
  deal: dealMail,
  "goal-completed": goalCompletedMail,
  "sync-failed": syncFailedMail,
  "friend-recommendation": friendRecommendationMail,
  "friend-new-game": friendNewGameMail,
  "friend-request": friendRequestMail,
  "friend-accepted": friendAcceptedMail,
} as const;

export const MAIL_TEMPLATES = {
  ...NOTIFICATION_MAILS,
  "verify-email": verifyEmailMail,
  notification: notificationMail,
} as const;

export type MailTemplateId = keyof typeof MAIL_TEMPLATES;
export type MailProps<Id extends MailTemplateId> =
  (typeof MAIL_TEMPLATES)[Id] extends MailTemplate<infer Props> ? Props : never;

type NotificationMailId = keyof typeof NOTIFICATION_MAILS;
export type NotificationMail = {
  [Id in NotificationMailId]: { id: Id; data: Omit<MailProps<Id>, keyof NotificationMailLinks> };
}[NotificationMailId];

export function renderMail<Id extends MailTemplateId>(id: Id, props: MailProps<Id>): RenderedMail {
  const template = MAIL_TEMPLATES[id] as unknown as MailTemplate<MailProps<Id>>;
  return renderLayout(template.render(props));
}

export function renderNotificationMail(
  { id, data }: NotificationMail,
  links: NotificationMailLinks,
): RenderedMail {
  return renderMail(id, { ...data, ...links } as MailProps<typeof id>);
}

export type { MailImage, RenderedMail } from "./types";
export type { SyncFailedMailData } from "./templates/sync-failed";
export type { MonthlyRecapMailData } from "./templates/monthly-recap";
