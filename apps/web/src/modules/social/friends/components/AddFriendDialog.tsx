"use client";

import { Button, Dialog } from "@questorylabs/ui";
import { formatFriendCode } from "@questorylabs/shared";
import type { AddFriendState } from "../social.friends.types";
import { FriendCodePanel } from "./FriendCodePanel";

export const AddFriendDialog = ({ state }: { state: AddFriendState }) => {
  const code = state.code.value?.code;
  if (state.dialog === "replace") {
    return (
      <Dialog open onClose={state.close} title="Replace your code?" size="lg">
        <p className="text-[#c4c4c8]">
          {code ? <span className="font-mono">{formatFriendCode(code)}</span> : "Your code"} and its
          link stop working right away. Your friends and open requests stay.
        </p>
        {state.regenerateError ? (
          <p role="alert" className="mt-3 text-sm text-[var(--danger)]">
            {state.regenerateError}
          </p>
        ) : null}
        <div className="mt-[22px] flex flex-wrap justify-end gap-2">
          <Button className="min-h-11" variant="secondary" onClick={state.backFromReplace}>
            Keep this code
          </Button>
          <Button
            className="min-h-11"
            variant="danger"
            disabled={state.regenerating}
            onClick={state.regenerate}
          >
            {state.regenerating ? "Replacing…" : "Replace code"}
          </Button>
        </div>
      </Dialog>
    );
  }
  return (
    <Dialog open={state.dialog === "add"} onClose={state.close} title="Add a friend" size="lg">
      <p className="text-center text-[var(--muted)]">Your friend code</p>
      <FriendCodePanel state={state} />
    </Dialog>
  );
};
