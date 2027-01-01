"use client";

import { useState, type PropsWithChildren } from "react";
import { useResource } from "@questorylabs/qhttp/react";
import { cloneElements } from "@questorylabs/ui";
import type { PrivacyViewer, SharedProfile } from "@questorylabs/shared";
import { api } from "@/lib/api";
import { SOCIAL_RESOURCE } from "@/lib/social";

export const ProfilePreviewController = ({ children }: PropsWithChildren) => {
  const [viewer, setViewer] = useState<PrivacyViewer>("friend");
  const profile = useResource({
    id: [...SOCIAL_RESOURCE.preview, viewer],
    load: () => api<SharedProfile>(`/social/preview/${viewer}`),
  });
  return cloneElements(children, { viewer, setViewer, profile });
};
