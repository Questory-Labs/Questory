"use client";

import { useEffect, useRef, useState, type PropsWithChildren } from "react";
import { useAction } from "@questorylabs/qhttp/react";
import { cloneElements } from "@questorylabs/ui";
import type { CatchUpItem, CatchUpRef, SocialOk } from "@questorylabs/shared";
import { useSocialGoal } from "@/hooks/useSocialGoal";
import { useUser } from "@/hooks/useUser";
import { api } from "@/lib/api";
import { parseApiError } from "@/lib/auth-api";
import { SOCIAL_RESOURCE } from "@/lib/social";
import { useAddFriend, useCatchUp } from "../friends/social.friends.hooks";

const keyOf = ({ domain, ref }: CatchUpRef) => `${domain}:${ref}`;

export const CatchUpController = ({ children }: PropsWithChildren) => {
  const { user } = useUser();
  const addFriend = useAddFriend();
  const catchUp = useCatchUp();
  const goal = useSocialGoal();
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  const markedSeen = useRef(false);

  const seen = useAction({
    run: () => api<SocialOk>("/social/catch-up/seen", { method: "POST" }),
  });
  const visibility = useAction({
    run: ({ item, hide }: { item: CatchUpItem; hide: boolean }) =>
      api<SocialOk>(`/social/catch-up/${hide ? "hide" : "unhide"}`, {
        method: "POST",
        body: JSON.stringify({ domain: item.domain, ref: item.ref }),
      }),
    onSuccess: (_, { item, hide }) =>
      setHidden((current) => ({ ...current, [keyOf(item)]: hide })),
  });
  const dismissal = useAction({
    run: (id: string) =>
      api<SocialOk>(`/social/recommendations/${encodeURIComponent(id)}/dismiss`, {
        method: "POST",
      }),
    touches: [[...SOCIAL_RESOURCE.catchUp]],
  });

  useEffect(() => {
    if (!catchUp.ready || markedSeen.current || user?.isDemo) return;
    markedSeen.current = true;
    seen.submit();
  }, [catchUp.ready, seen, user?.isDemo]);

  const failure = visibility.error ?? dismissal.error;

  return cloneElements(children, {
    catchUp,
    me: { name: user?.personaName || "You", avatarUrl: user?.avatarUrl ?? null },
    addFriend,
    goal,
    isHidden: (item: CatchUpRef) => Boolean(hidden[keyOf(item)]),
    hide: (item: CatchUpItem) => visibility.submit({ item, hide: true }),
    unhide: (item: CatchUpItem) => visibility.submit({ item, hide: false }),
    dismiss: (id: string) => dismissal.submit(id),
    dismissing: dismissal.busy,
    actionError: failure ? parseApiError(failure).message : goal.error,
  });
};
