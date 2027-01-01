import { goalArt } from "../art";
import { big, button, rows, title, typeFooter } from "../components";
import { count, dayOf, plural } from "../format";
import { MAIL_THEME as t } from "../theme";
import type { MailTemplate, NotificationMailLinks } from "../types";
import { SAMPLE_SETTINGS, SAMPLE_SITE } from "./samples";

export type GoalCompletedMailData = {
  goalId: string;
  person: string;
  name: string;
  backlog: boolean;
  progress: number;
  target: number | null;
  startedAt: string;
  finishedAt: string;
};

const sample = {
  url: `${SAMPLE_SITE}/recommendations/goals`,
  settingsUrl: SAMPLE_SETTINGS,
  person: "sample-person",
  startedAt: "2026-10-01T09:00:00Z",
  finishedAt: "2026-12-28T19:30:00Z",
};

export const goalCompletedMail: MailTemplate<GoalCompletedMailData & NotificationMailLinks> = {
  name: "Goal finished",
  samples: {
    Backlog: {
      ...sample,
      goalId: "sample-1",
      name: "Clear 12 backlog games",
      backlog: true,
      progress: 12,
      target: 12,
    },
    "No count": {
      ...sample,
      goalId: "sample-2",
      name: "Finish Hollow Knight",
      backlog: false,
      progress: 0,
      target: null,
    },
  },
  render(props) {
    const { goalId, person, name, backlog, progress, target, startedAt, finishedAt } = props;
    const reached = target !== null && target > 0 && progress >= target;
    const headline =
      backlog && reached
        ? `You cleared ${plural(progress, "backlog game")}`
        : `You finished “${name}”`;
    return {
      subject: headline,
      preheader: `Goal finished on ${dayOf(finishedAt)}.`,
      art: { svg: goalArt(person, goalId), alt: "" },
      body: [
        ...(reached ? [big(`${count(progress)} of ${count(target)}`, t.ok)] : []),
        title(headline),
        rows([
          ["Started", dayOf(startedAt)],
          ["Finished", dayOf(finishedAt)],
        ]),
        ...button("Pick the next goal", props.url, t.ok),
      ],
      footer: typeFooter("goal-completed", props.settingsUrl),
    };
  },
};
