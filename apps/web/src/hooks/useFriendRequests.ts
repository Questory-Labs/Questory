"use client";

import { useResource } from "@questorylabs/qhttp/react";
import type { FriendRequestList } from "@questorylabs/shared";
import { api } from "@/lib/api";
import { SOCIAL_RESOURCE } from "@/lib/social";

export const FRIEND_REQUESTS_FRESH_MS = 60_000;

export const useFriendRequests = (opts?: { enabled?: boolean }) =>
  useResource({
    id: SOCIAL_RESOURCE.requests,
    load: () => api<FriendRequestList>("/social/requests"),
    when: opts?.enabled ?? true,
    freshFor: FRIEND_REQUESTS_FRESH_MS,
  });
