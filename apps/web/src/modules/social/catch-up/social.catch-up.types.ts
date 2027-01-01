import type { UseResourceResult } from "@questorylabs/qhttp/react";
import type { CatchUpItem, CatchUpRef, CatchUpResponse, SocialUser } from "@questorylabs/shared";
import type { SocialGoalState } from "@/hooks/useSocialGoal";
import type { AddFriendState } from "../friends/social.friends.types";

export type CatchUpViewProps = {
  catchUp: UseResourceResult<CatchUpResponse>;
  me: Pick<SocialUser, "name" | "avatarUrl">;
  addFriend: AddFriendState;
  goal: SocialGoalState;
  isHidden: (item: CatchUpRef) => boolean;
  hide: (item: CatchUpItem) => void;
  unhide: (item: CatchUpItem) => void;
  dismiss: (id: string) => void;
  dismissing: boolean;
  actionError: string | null;
};
