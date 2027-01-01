"use client";

import { useEffect, useRef } from "react";
import { useAction, useResource } from "@questorylabs/qhttp/react";
import type { FriendRelationship, SocialOk } from "@questorylabs/shared";
import { useUser } from "@/hooks/useUser";
import { api } from "@/lib/api";
import { parseApiError } from "@/lib/auth-api";
import { SOCIAL_RESOURCE } from "@/lib/social";
import { sendFriendRequest } from "../friends/social.friends.hooks";
import { takeRememberedRequest } from "./social.public.utils";

type PublicAction = { kind: "add" } | { kind: "accept" | "cancel"; requestId: string };

export const usePublicFriendship = (code: string) => {
  const { authReady, isAuthenticated } = useUser();
  const resumed = useRef(false);
  const relationship = useResource({
    id: [...SOCIAL_RESOURCE.relationship, code],
    load: () => api<FriendRelationship>(`/social/relationship/${code}`),
    when: isAuthenticated,
  });
  const action = useAction({
    run: (input: PublicAction): Promise<unknown> => {
      if (input.kind === "add") return sendFriendRequest({ code });
      const path = `/social/requests/${encodeURIComponent(input.requestId)}`;
      return input.kind === "accept"
        ? api<SocialOk>(`${path}/accept`, { method: "POST" })
        : api<SocialOk>(path, { method: "DELETE" });
    },
    touches: [["social"]],
  });

  const { submit } = action;
  const value = relationship.value;
  useEffect(() => {
    if (!value || resumed.current) return;
    resumed.current = true;
    if (takeRememberedRequest(code) && value.status === "none" && value.allowsRequests) {
      submit({ kind: "add" });
    }
  }, [code, submit, value]);

  return {
    authReady,
    isAuthenticated,
    relationship,
    act: (input: PublicAction) => submit(input),
    busy: action.busy,
    error: action.error ? parseApiError(action.error).message : null,
  };
};
