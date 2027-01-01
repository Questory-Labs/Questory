import type { UseResourceResult } from "@questorylabs/qhttp/react";
import type {
  CatchUpResponse,
  FriendCodeResponse,
  FriendRequestList,
  FriendSuggestionList,
  QuestoryFriendList,
} from "@questorylabs/shared";

export type FriendMessage = { ok: boolean; text: string };

export type FriendCodeState = {
  code: UseResourceResult<FriendCodeResponse>;
  copied: "link" | "code" | "failed" | null;
  copyLink: () => void;
  copyCode: () => void;
  regenerate: () => void;
  regenerating: boolean;
  regenerateError: string | null;
  typed: string;
  setTyped: (value: string) => void;
  send: () => void;
  sending: boolean;
  message: FriendMessage | null;
  reset: () => void;
};

export type AddFriendDialogMode = "add" | "replace";

export type AddFriendState = FriendCodeState & {
  dialog: AddFriendDialogMode | null;
  open: () => void;
  close: () => void;
  askReplace: () => void;
  backFromReplace: () => void;
};

export type FriendRowAction =
  | { kind: "accept" | "decline" | "cancel"; id: string }
  | { kind: "add"; steamId: string };

export type FriendsPeopleViewProps = {
  friends: UseResourceResult<QuestoryFriendList>;
  requests: UseResourceResult<FriendRequestList>;
  suggestions: UseResourceResult<FriendSuggestionList>;
  catchUp: UseResourceResult<CatchUpResponse>;
  page: number;
  setPage: (page: number) => void;
  addFriend: AddFriendState;
  act: (action: FriendRowAction) => void;
  acting: FriendRowAction | null;
  actionError: string | null;
};
