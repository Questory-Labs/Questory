import {
  NOTIFICATION_TYPE_LABELS,
  NotificationTypeSchema,
  type NotificationType,
} from "../../notifications";
import { button, footnote, paragraph } from "../components";
import { MAIL_THEME } from "../theme";
import type { MailTemplate } from "../types";

export type NotificationMailProps = {
  type: string;
  title: string;
  body: string | null;
  url: string | null;
  settingsUrl: string;
};

const ACTIONS: Record<NotificationType, { label: string; color: string }> = {
  deal: { label: "View wishlist", color: MAIL_THEME.accent },
  "monthly-recap": { label: "See your recap", color: MAIL_THEME.warm },
  "sync-failed": { label: "Check connections", color: MAIL_THEME.danger },
  "goal-completed": { label: "View goals", color: MAIL_THEME.ok },
  "friend-new-game": { label: "Open in Questory", color: MAIL_THEME.accent },
};

const settingsUrl = "https://questory.example/settings/profile";

export const notificationMail: MailTemplate<NotificationMailProps> = {
  name: "Notification",
  samples: {
    "Wishlist deal": {
      type: "deal",
      title: "Target price hit",
      body: "Hades looks like a good buy right now.",
      url: "https://questory.example/wishlist",
      settingsUrl,
    },
    "Monthly recap": {
      type: "monthly-recap",
      title: "Your November 2026 recap is ready",
      body: "See how your month of games, music and shows went.",
      url: "https://questory.example/music/rewind",
      settingsUrl,
    },
    "Sync failed": {
      type: "sync-failed",
      title: "Steam sync failed",
      body: "library stopped with: Lost connection to the database",
      url: "https://questory.example/settings/connections",
      settingsUrl,
    },
    "Goal completed": {
      type: "goal-completed",
      title: "Goal completed",
      body: 'You finished "Clear 12 backlog games".',
      url: "https://questory.example/recommendations/goals",
      settingsUrl,
    },
    "Channel test": {
      type: "test",
      title: "Test notification",
      body: "Questory can reach this channel.",
      url: "https://questory.example/settings/profile",
      settingsUrl,
    },
    "Long text, no link": {
      type: "deal",
      title: "The Extraordinarily Long Adventures of a Game Whose Publisher Never Heard of Short Titles",
      body: `<b>Markup</b> & "quotes" stay literal.\n${"unbroken".repeat(20)}`,
      url: null,
      settingsUrl,
    },
  },
  render({ type, title, body, url, settingsUrl: manageUrl }) {
    const known = NotificationTypeSchema.safeParse(type);
    const action = known.success
      ? ACTIONS[known.data]
      : { label: "Open in Questory", color: MAIL_THEME.accent };
    const reason = known.success
      ? `You get this email because "${NOTIFICATION_TYPE_LABELS[known.data]}" is on for this address.`
      : "You get this email because this address is a Questory notification channel.";
    return {
      subject: `Questory: ${title}`.slice(0, 200),
      preheader: body || title,
      heading: title,
      body: [
        ...(body ? [paragraph(body)] : []),
        ...(url ? [button(action.label, url, action.color)] : []),
      ],
      footer: [footnote(reason, { label: "Manage notifications", url: manageUrl })],
    };
  },
};
