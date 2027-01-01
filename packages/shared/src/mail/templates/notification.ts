import {
  NotificationTypeSchema,
  type NotificationType,
} from "../../notifications";
import { letterArt } from "../art";
import { button, footer, paragraph, title as heading, typeFooter } from "../components";
import type { MailTemplate, NotificationMailLinks } from "../types";
import { SAMPLE_SETTINGS, SAMPLE_SITE } from "./samples";

export type NotificationMailProps = NotificationMailLinks & {
  type: string;
  title: string;
  body: string | null;
};

const ACTIONS: Record<NotificationType, string> = {
  deal: "Open wishlist",
  "monthly-recap": "See the full recap",
  "sync-failed": "Check connections",
  "goal-completed": "Pick the next goal",
  "friend-new-game": "See the game",
  "friend-request": "See the request",
  "friend-accepted": "See their profile",
  "friend-recommendation": "Open in Catch up",
};

export const notificationMail: MailTemplate<NotificationMailProps> = {
  name: "Other",
  samples: {
    "Channel test": {
      type: "test",
      title: "Test notification",
      body: "Questory can reach this channel.",
      url: SAMPLE_SETTINGS,
      settingsUrl: SAMPLE_SETTINGS,
    },
    "No details": {
      type: "deal",
      title: "Target price hit",
      body: "Hades looks like a good buy right now.",
      url: `${SAMPLE_SITE}/wishlist`,
      settingsUrl: SAMPLE_SETTINGS,
    },
    "Long text, no link": {
      type: "deal",
      title: "The Extraordinarily Long Adventures of a Game Whose Publisher Never Heard of Short Titles",
      body: `<b>Markup</b> & "quotes" stay literal.\n${"unbroken".repeat(20)}`,
      url: null,
      settingsUrl: SAMPLE_SETTINGS,
    },
  },
  render({ type, title, body, url, settingsUrl }) {
    const known = NotificationTypeSchema.safeParse(type);
    return {
      subject: title,
      preheader: body || title,
      art: { svg: letterArt(`${type}|${title}`), alt: "" },
      body: [
        heading(title),
        ...(body ? [paragraph(body)] : []),
        ...button(known.success ? ACTIONS[known.data] : "Open Questory", url),
      ],
      footer: known.success
        ? typeFooter(known.data, settingsUrl)
        : footer(
            "You get this because this address is a Questory notification channel.",
            settingsUrl,
          ),
    };
  },
};
