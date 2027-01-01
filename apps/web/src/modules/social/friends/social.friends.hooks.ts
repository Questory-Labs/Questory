"use client";

import { useEffect, useState } from "react";
import { useAction, useResource, useStore } from "@questorylabs/qhttp/react";
import {
  formatFriendCode,
  normalizeFriendCode,
  type CatchUpResponse,
  type FriendCodeResponse,
  type FriendRequestCreate,
  type FriendRequestResult,
} from "@questorylabs/shared";
import { api } from "@/lib/api";
import { parseApiError } from "@/lib/auth-api";
import { copyText } from "@/lib/clipboard";
import { SOCIAL_RESOURCE } from "@/lib/social";
import { ADD_FRIEND_PARAM, CATCH_UP_FRESH_MS } from "./social.friends.constants";
import type {
  AddFriendDialogMode,
  AddFriendState,
  FriendCodeState,
  FriendMessage,
  FriendRowAction,
} from "./social.friends.types";

export const sendFriendRequest = (body: FriendRequestCreate) =>
  api<FriendRequestResult>("/social/requests", {
    method: "POST",
    body: JSON.stringify(body),
  });

const FRIEND_TOUCHES = [
  [...SOCIAL_RESOURCE.friends],
  [...SOCIAL_RESOURCE.requests],
  [...SOCIAL_RESOURCE.suggestions],
  [...SOCIAL_RESOURCE.catchUp],
  [...SOCIAL_RESOURCE.relationship],
];

export const useCatchUp = () =>
  useResource({
    id: SOCIAL_RESOURCE.catchUp,
    load: () => api<CatchUpResponse>("/social/catch-up"),
    freshFor: CATCH_UP_FRESH_MS,
  });

const useFriendCode = (onReplaced: () => void): FriendCodeState => {
  const store = useStore();
  const [copied, setCopied] = useState<FriendCodeState["copied"]>(null);
  const [typed, setTypedState] = useState("");
  const [message, setMessage] = useState<FriendMessage | null>(null);
  const code = useResource({
    id: SOCIAL_RESOURCE.code,
    load: () => api<FriendCodeResponse>("/social/code"),
  });
  const replace = useAction({
    run: () => api<FriendCodeResponse>("/social/code/regenerate", { method: "POST" }),
    onSuccess: (next) => {
      store.push([...SOCIAL_RESOURCE.code], next);
      setCopied(null);
      onReplaced();
    },
  });
  const request = useAction({
    run: (value: string) => sendFriendRequest({ code: value }),
    touches: FRIEND_TOUCHES,
    onSuccess: (result) => {
      setTypedState("");
      setMessage({
        ok: true,
        text: result.status === "accepted" ? "You're friends now." : "Request sent.",
      });
    },
    onError: (err) => setMessage({ ok: false, text: parseApiError(err).message }),
  });

  const copy = async (kind: "link" | "code", value: string) =>
    setCopied((await copyText(value)) ? kind : "failed");

  return {
    code,
    copied,
    copyLink: () => {
      if (code.value) void copy("link", code.value.url);
    },
    copyCode: () => {
      if (code.value) void copy("code", formatFriendCode(code.value.code));
    },
    regenerate: () => replace.submit(),
    regenerating: replace.busy,
    regenerateError: replace.error ? parseApiError(replace.error).message : null,
    typed,
    setTyped: (value) => {
      setTypedState(value);
      setMessage(null);
    },
    send: () => {
      const normalized = normalizeFriendCode(typed);
      if (!normalized) {
        setMessage({ ok: false, text: "Codes have 10 letters and numbers." });
        return;
      }
      if (normalized === code.value?.code) {
        setMessage({ ok: false, text: "That's your own code." });
        return;
      }
      request.submit(normalized);
    },
    sending: request.busy,
    message,
    reset: () => {
      setCopied(null);
      setMessage(null);
      setTypedState("");
      replace.reset();
    },
  };
};

export const useAddFriend = (): AddFriendState => {
  const [dialog, setDialog] = useState<AddFriendDialogMode | null>(null);
  const [replaceFrom, setReplaceFrom] = useState<AddFriendDialogMode | null>(null);
  const friendCode = useFriendCode(() => setDialog(replaceFrom));

  useEffect(() => {
    if (new URLSearchParams(window.location.search).has(ADD_FRIEND_PARAM)) setDialog("add");
  }, []);

  return {
    ...friendCode,
    dialog,
    open: () => {
      friendCode.reset();
      setDialog("add");
    },
    close: () => setDialog(null),
    askReplace: () => {
      setReplaceFrom(dialog);
      setDialog("replace");
    },
    backFromReplace: () => setDialog(replaceFrom),
  };
};

const runRowAction = (action: FriendRowAction): Promise<unknown> => {
  if (action.kind === "add") return sendFriendRequest({ steamId: action.steamId });
  const path = `/social/requests/${encodeURIComponent(action.id)}`;
  return action.kind === "cancel"
    ? api(path, { method: "DELETE" })
    : api(`${path}/${action.kind}`, { method: "POST" });
};

export const useFriendActions = () => {
  const action = useAction({ run: runRowAction, touches: FRIEND_TOUCHES });
  return {
    act: (input: FriendRowAction) => action.submit(input),
    acting: action.busy ? (action.input ?? null) : null,
    actionError: action.error ? parseApiError(action.error).message : null,
  };
};
