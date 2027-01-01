"use client";

import { Button } from "@questorylabs/ui";
import type { CatchUpItem, SocialUser } from "@questorylabs/shared";
import { SocialCover } from "@/components/social/SocialCover";
import type { SocialGoalState } from "@/hooks/useSocialGoal";
import { behindText, catchUpTime, SOCIAL_COLOR } from "@/lib/social";
import { ProgressTrack } from "./ProgressTrack";

export const BehindRow = ({
  item,
  me,
  goal,
  hidden,
  onHide,
  onUnhide,
}: {
  item: CatchUpItem;
  me: Pick<SocialUser, "name" | "avatarUrl">;
  goal: SocialGoalState;
  hidden: boolean;
  onHide: () => void;
  onUnhide: () => void;
}) => {
  if (hidden) {
    return (
      <li className="flex min-h-[64px] items-center justify-between gap-4 border-t border-white/[0.08]">
        <p className="min-w-0 text-[var(--muted)]">{item.name} is hidden.</p>
        <Button
          className="min-h-11"
          variant="ghost"
          aria-label={`Undo hiding ${item.name}`}
          onClick={onUnhide}
        >
          Undo
        </Button>
      </li>
    );
  }
  const time = catchUpTime(item);
  const goalSet = goal.isSet(item);
  return (
    <li className="grid grid-cols-[60px_minmax(0,1fr)] items-center gap-4 border-t border-white/[0.08] py-5 md:grid-cols-[84px_minmax(0,0.9fr)_minmax(0,1.3fr)_auto] md:gap-5">
      <SocialCover name={item.name} src={item.imageUrl} size="xl" />
      <div className="min-w-0">
        <p className="break-words text-lg leading-snug">{item.name}</p>
        <p className="text-sm" style={{ color: SOCIAL_COLOR[item.domain] }}>
          {behindText(item)}
        </p>
        {time ? <p className="text-sm text-[var(--muted)]">{time}</p> : null}
      </div>
      <div className="col-span-2 md:col-span-1">
        <ProgressTrack item={item} me={me} />
      </div>
      <div className="col-span-2 flex gap-1.5 md:col-span-1 md:justify-end">
        {goal.enabled ? (
          <Button
            className="min-h-11"
            variant={goalSet ? "ghost" : "secondary"}
            disabled={goal.busy}
            aria-label={goalSet ? `Undo goal for ${item.name}` : `Make ${item.name} a goal`}
            onClick={() =>
              goal.toggle({
                domain: item.domain,
                ref: item.ref,
                name: item.name,
                minutes: item.minutesBehind,
              })
            }
          >
            {goalSet ? "Goal set. Undo" : "Make it a goal"}
          </Button>
        ) : null}
        <Button
          className="min-h-11"
          variant="ghost"
          aria-label={`Hide ${item.name}`}
          onClick={onHide}
        >
          Hide
        </Button>
      </div>
    </li>
  );
};
