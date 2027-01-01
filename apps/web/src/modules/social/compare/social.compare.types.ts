import type { UseResourceResult } from "@questorylabs/qhttp/react";
import type { ProfileCompare, SocialPeriod, SocialUser } from "@questorylabs/shared";
import type { RecommendState } from "@/hooks/useRecommend";
import type { SocialGoalState } from "@/hooks/useSocialGoal";

export type CompareViewProps = {
  friendId: string;
  compare: UseResourceResult<ProfileCompare>;
  notFriends: boolean;
  me: Pick<SocialUser, "name" | "avatarUrl">;
  period: SocialPeriod;
  setPeriod: (period: SocialPeriod) => void;
  recommend: RecommendState;
  goal: SocialGoalState;
};
