"use client";

import { useResource } from "@questorylabs/qhttp/react";
import type { ProfileCompare } from "@questorylabs/shared";
import { api } from "@/lib/api";

export const useProfileCompare = (friendId: string, enabled = true) =>
  useResource({
    id: ["social", "compare", friendId],
    load: () =>
      api<ProfileCompare>(`/social/friends/${encodeURIComponent(friendId)}/compare`),
    when: enabled && Boolean(friendId),
  });
