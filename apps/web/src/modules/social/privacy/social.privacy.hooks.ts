"use client";

import { useAction, useResource, useStore } from "@questorylabs/qhttp/react";
import type { PrivacySettings, PrivacyUpdate } from "@questorylabs/shared";
import { api } from "@/lib/api";
import { parseApiError } from "@/lib/auth-api";
import type { PrivacyState } from "./social.privacy.types";

export const PRIVACY_RESOURCE_ID = ["privacy"] as const;

export const applyPrivacyUpdate = (
  current: PrivacySettings,
  { audiences, emailTypes, ...flags }: PrivacyUpdate,
): PrivacySettings => ({
  ...current,
  ...flags,
  audiences: { ...current.audiences, ...audiences },
  email: emailTypes ? { ...current.email, types: emailTypes } : current.email,
});

export const usePrivacySettings = (): PrivacyState => {
  const store = useStore();
  const settings = useResource({
    id: PRIVACY_RESOURCE_ID,
    load: () => api<PrivacySettings>("/privacy"),
  });
  const save = useAction({
    run: (patch: PrivacyUpdate) =>
      api<PrivacySettings>("/privacy", { method: "PATCH", body: JSON.stringify(patch) }),
    optimistic: (patch) => [
      [
        PRIVACY_RESOURCE_ID,
        (previous) =>
          previous ? applyPrivacyUpdate(previous as PrivacySettings, patch) : previous,
      ],
    ],
    onSuccess: (next) => {
      store.push(PRIVACY_RESOURCE_ID, next);
      store.touch(["social"]);
    },
  });
  const resend = useAction({
    run: () => api<PrivacySettings>("/privacy/email/resend", { method: "POST" }),
    onSuccess: (next) => store.push(PRIVACY_RESOURCE_ID, next),
  });
  const failure = save.error ?? resend.error;
  return {
    settings,
    update: (patch) => {
      resend.reset();
      save.submit(patch);
    },
    saving: save.busy,
    error: failure ? parseApiError(failure).message : null,
    resend: () => resend.submit(),
    resending: resend.busy,
    resent: resend.succeeded,
  };
};
