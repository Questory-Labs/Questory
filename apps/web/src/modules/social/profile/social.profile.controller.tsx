"use client";

import { useState, type PropsWithChildren } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAction, useResource, useStore } from "@questorylabs/qhttp/react";
import { cloneElements } from "@questorylabs/ui";
import type { FriendProfile, SocialOk } from "@questorylabs/shared";
import { useProfileCompare } from "@/hooks/useProfileCompare";
import { useRecommend } from "@/hooks/useRecommend";
import { api } from "@/lib/api";
import { parseApiError } from "@/lib/auth-api";
import type { FriendProfileDialog } from "./social.profile.types";

export const FriendProfileController = ({ children }: PropsWithChildren) => {
  const { userId: friendId } = useParams<{ userId: string }>();
  const router = useRouter();
  const store = useStore();
  const [dialog, setDialog] = useState<FriendProfileDialog>(null);
  const path = `/social/friends/${encodeURIComponent(friendId)}`;
  const profile = useResource({
    id: ["social", "profile", friendId],
    load: () => api<FriendProfile>(`${path}/profile`),
  });
  const compare = useProfileCompare(friendId, dialog === "recommend");
  const recommend = useRecommend(friendId);
  const remove = useAction({
    run: () => api<SocialOk>(path, { method: "DELETE" }),
    onSuccess: () => {
      router.push("/friends");
      store.drop(["social"]);
    },
  });

  return cloneElements(children, {
    friendId,
    profile,
    notFriends: profile.failed && parseApiError(profile.error).status === 404,
    compare,
    recommend,
    dialog,
    openRecommend: () => {
      recommend.reset();
      setDialog("recommend");
    },
    openRemove: () => {
      remove.reset();
      setDialog("remove");
    },
    closeDialog: () => setDialog(null),
    remove: () => remove.submit(),
    removing: remove.busy,
    removeError: remove.error ? parseApiError(remove.error).message : null,
  });
};
