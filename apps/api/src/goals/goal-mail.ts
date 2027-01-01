import { GOAL_KIND_BACKLOG_CLEAR } from "@questorylabs/shared";
import type { NotificationMail } from "@questorylabs/shared/mail";

type FinishedGoal = {
  id: string;
  name: string;
  kind: string;
  progressValue: number;
  targetValue: number | null;
  acceptedAt: Date;
};

export const goalMail = (userId: string, goal: FinishedGoal, finishedAt: Date): NotificationMail => ({
  id: "goal-completed",
  data: {
    goalId: goal.id,
    person: userId,
    name: goal.name,
    backlog: goal.kind === GOAL_KIND_BACKLOG_CLEAR,
    progress: goal.progressValue,
    target: goal.targetValue,
    startedAt: goal.acceptedAt.toISOString(),
    finishedAt: finishedAt.toISOString(),
  },
});
