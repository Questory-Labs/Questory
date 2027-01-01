"use client";

import { useState, type PropsWithChildren } from "react";
import { useParams } from "next/navigation";
import { cloneElements } from "@questorylabs/ui";
import type { ProfileCompare, SocialPeriod } from "@questorylabs/shared";
import { useProfileCompare } from "@/hooks/useProfileCompare";
import { useRecommend } from "@/hooks/useRecommend";
import { useSocialGoal } from "@/hooks/useSocialGoal";
import { useUser } from "@/hooks/useUser";
import { parseApiError } from "@/lib/auth-api";

const startingPeriod = (compare: ProfileCompare | undefined): SocialPeriod =>
  !compare ||
  compare.domains.some(({ year }) => year.total.you > 0 || year.total.friend > 0)
    ? "year"
    : "all";

export const CompareController = ({ children }: PropsWithChildren) => {
  const { userId: friendId } = useParams<{ userId: string }>();
  const { user } = useUser();
  const [chosen, setPeriod] = useState<SocialPeriod | null>(null);
  const compare = useProfileCompare(friendId);
  const recommend = useRecommend(friendId);
  const goal = useSocialGoal();

  return cloneElements(children, {
    friendId,
    compare,
    notFriends: compare.failed && parseApiError(compare.error).status === 404,
    me: { name: user?.personaName || "You", avatarUrl: user?.avatarUrl ?? null },
    period: chosen ?? startingPeriod(compare.value),
    setPeriod,
    recommend,
    goal,
  });
};
