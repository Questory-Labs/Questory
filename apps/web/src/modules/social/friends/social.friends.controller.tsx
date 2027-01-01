"use client";

import { useState, type PropsWithChildren } from "react";
import { useResource } from "@questorylabs/qhttp/react";
import { cloneElements } from "@questorylabs/ui";
import type { FriendSuggestionList, QuestoryFriendList } from "@questorylabs/shared";
import { useFriendRequests } from "@/hooks/useFriendRequests";
import { api } from "@/lib/api";
import { QUESTORY_FRIENDS_PAGE_SIZE } from "@/lib/pagination";
import { SOCIAL_RESOURCE } from "@/lib/social";
import { useAddFriend, useCatchUp, useFriendActions } from "./social.friends.hooks";

export const FriendsPeopleController = ({ children }: PropsWithChildren) => {
  const [page, setPage] = useState(1);
  const addFriend = useAddFriend();
  const actions = useFriendActions();
  const requests = useFriendRequests();
  const catchUp = useCatchUp();
  const friends = useResource({
    id: [...SOCIAL_RESOURCE.friends, page],
    keepPrevious: true,
    load: () =>
      api<QuestoryFriendList>(
        `/social/friends?page=${page}&pageSize=${QUESTORY_FRIENDS_PAGE_SIZE}`,
      ),
  });
  const suggestions = useResource({
    id: SOCIAL_RESOURCE.suggestions,
    load: () => api<FriendSuggestionList>("/social/suggestions"),
  });

  return cloneElements(children, {
    friends,
    requests,
    suggestions,
    catchUp,
    page,
    setPage,
    addFriend,
    ...actions,
  });
};
