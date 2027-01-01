"use client";

import { useId, type FormEvent } from "react";
import Link from "next/link";
import { Button, ResourceStatus, Skeleton } from "@questorylabs/ui";
import { formatFriendCode } from "@questorylabs/shared";
import type { AddFriendState } from "../social.friends.types";

export const FriendCodePanel = ({ state }: { state: AddFriendState }) => {
  const inputId = useId();
  const messageId = useId();
  const { code, copied, message } = state;

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    state.send();
  };

  return (
    <>
      <ResourceStatus
        failed={code.failed}
        empty={code.empty}
        loading={<Skeleton className="mx-auto mt-2 h-[88px] w-64" />}
        error={
          <div className="flex flex-col items-center gap-2 text-sm text-[var(--danger)]">
            <p>Could not load your code.</p>
            <Button size="sm" variant="secondary" onClick={() => void code.reload()}>
              Try again
            </Button>
          </div>
        }
      >
        <p className="mt-2 mb-3.5 text-center font-mono text-[clamp(25px,7vw,34px)] tracking-[0.04em]">
          {code.value ? formatFriendCode(code.value.code) : null}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          {code.value?.linkEnabled ? (
            <Button className="min-h-11" onClick={state.copyLink}>
              {copied === "link" ? "Link copied" : "Copy link"}
            </Button>
          ) : null}
          <Button className="min-h-11" variant="secondary" onClick={state.copyCode}>
            {copied === "code" ? "Code copied" : "Copy code"}
          </Button>
          <Button className="min-h-11" variant="ghost" onClick={state.askReplace}>
            New code
          </Button>
        </div>
        <p role="status" className="mt-3.5 text-center text-sm text-[var(--muted)]">
          {copied === "failed"
            ? "Your browser blocked copying. Select the code instead."
            : "Anyone with it can ask. You decide who gets in."}
        </p>
        {code.value && !code.value.linkEnabled ? (
          <p className="mt-1 text-center text-sm text-[var(--muted)]">
            Your link is off in{" "}
            <Link
              href="/settings/profile#profile-privacy"
              className="!text-[var(--ink)] !underline underline-offset-4"
            >
              privacy settings
            </Link>
            . Your code still works.
          </p>
        ) : null}
      </ResourceStatus>
      <form onSubmit={onSubmit} className="mt-6 border-t border-white/[0.08] pt-5">
        <label htmlFor={inputId} className="text-sm text-[var(--muted)]">
          Have a friend&apos;s code or link?
        </label>
        <div className="mt-2 flex flex-wrap gap-2">
          <input
            id={inputId}
            value={state.typed}
            onChange={(event) => state.setTyped(event.target.value)}
            placeholder="XXXXX-XXXXX"
            autoComplete="off"
            maxLength={300}
            aria-describedby={messageId}
            aria-invalid={message ? !message.ok : undefined}
            className="min-h-[46px] min-w-0 flex-[1_1_190px] rounded-full border border-white/[0.14] bg-black/30 px-4 font-mono text-base"
          />
          <Button
            type="submit"
            variant="secondary"
            className="min-h-[46px]"
            disabled={state.sending || !state.typed.trim()}
          >
            {state.sending ? "Sending…" : "Send request"}
          </Button>
        </div>
        <p
          id={messageId}
          role="status"
          className={`mt-2 min-h-[21px] text-sm ${
            message?.ok ? "text-[var(--ok)]" : "text-[#ff9c9c]"
          }`}
        >
          {message?.text}
        </p>
      </form>
    </>
  );
};
