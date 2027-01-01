"use client";

import { useState } from "react";
import { useAction } from "@questorylabs/qhttp/react";
import type { FriendRecommendationCreate, SocialDomain, SocialOk } from "@questorylabs/shared";
import { api } from "@/lib/api";
import { parseApiError } from "@/lib/auth-api";

const keyOf = (item: { domain: SocialDomain; ref: string }) => `${item.domain}:${item.ref}`;

export const useRecommend = (friendId: string) => {
  const [sent, setSent] = useState<Record<string, boolean>>({});
  const action = useAction({
    run: (input: Omit<FriendRecommendationCreate, "friendId">) =>
      api<SocialOk>("/social/recommendations", {
        method: "POST",
        body: JSON.stringify({ ...input, friendId }),
      }),
    onSuccess: (_, input) => setSent((current) => ({ ...current, [keyOf(input)]: true })),
  });
  return {
    send: (input: Omit<FriendRecommendationCreate, "friendId">) => action.submit(input),
    isSent: (item: { domain: SocialDomain; ref: string }) => Boolean(sent[keyOf(item)]),
    busy: action.busy,
    error: action.error ? parseApiError(action.error).message : null,
    reset: action.reset,
  };
};

export type RecommendState = ReturnType<typeof useRecommend>;
