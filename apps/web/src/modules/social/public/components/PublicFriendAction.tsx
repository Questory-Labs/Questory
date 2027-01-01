"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Button, buttonVariants, Skeleton } from "@questorylabs/ui";
import { usePublicFriendship } from "../social.public.hooks";
import { rememberRequest } from "../social.public.utils";

const linkButton = (variant: "primary" | "secondary") =>
  `${buttonVariants({ variant })} min-h-11`;

const Note = ({ children }: { children: ReactNode }) => (
  <p className="text-sm text-[var(--muted)]">{children}</p>
);

const SignedOut = ({ code, name }: { code: string; name: string }) => {
  const [asking, setAsking] = useState(false);
  const next = encodeURIComponent(`/u/${code}`);
  if (!asking) {
    return (
      <Button className="min-h-11" onClick={() => setAsking(true)}>
        Add {name} as a friend
      </Button>
    );
  }
  return (
    <div
      role="status"
      className="flex basis-full flex-wrap items-center gap-x-5 gap-y-3 rounded-[22px] border border-[var(--accent)]/35 bg-[var(--accent)]/[0.08] px-[22px] py-[18px]"
    >
      <p className="flex-[1_1_260px]">
        You need a Questory account. Once you&apos;re in, your request goes to {name}.
      </p>
      <div className="flex flex-wrap gap-2">
        <Link
          href={`/register?next=${next}`}
          onClick={() => rememberRequest(code)}
          className={linkButton("primary")}
        >
          Create account
        </Link>
        <Link
          href={`/login?next=${next}`}
          onClick={() => rememberRequest(code)}
          className={linkButton("secondary")}
        >
          Sign in
        </Link>
      </div>
    </div>
  );
};

export const PublicFriendAction = ({ code, name }: { code: string; name: string }) => {
  const { authReady, isAuthenticated, relationship, act, busy, error } = usePublicFriendship(code);

  if (!authReady) return <Skeleton className="h-11 w-40 rounded-full" />;
  if (!isAuthenticated) return <SignedOut code={code} name={name} />;
  if (relationship.failed) {
    return (
      <Button
        className="min-h-11"
        variant="secondary"
        onClick={() => void relationship.reload()}
      >
        Could not check. Try again
      </Button>
    );
  }
  const value = relationship.value;
  if (!value) return <Skeleton className="h-11 w-40 rounded-full" />;

  const control = (): ReactNode => {
    if (value.status === "self") {
      return (
        <Link href="/settings/profile#profile-privacy" className={linkButton("secondary")}>
          This is you. Edit privacy
        </Link>
      );
    }
    if (value.status === "friends" && value.friendId) {
      return (
        <Link href={`/friends/profile/${value.friendId}`} className={linkButton("secondary")}>
          You&apos;re friends. See profile
        </Link>
      );
    }
    const { requestId } = value;
    if (value.status === "incoming" && requestId) {
      return (
        <Button
          className="min-h-11"
          disabled={busy}
          onClick={() => act({ kind: "accept", requestId })}
        >
          Accept {name}&apos;s request
        </Button>
      );
    }
    if (value.status === "outgoing" && requestId) {
      return (
        <div className="flex flex-wrap items-center gap-3">
          <Note>Request sent.</Note>
          <Button
            className="min-h-11"
            variant="ghost"
            disabled={busy}
            onClick={() => act({ kind: "cancel", requestId })}
          >
            Cancel request
          </Button>
        </div>
      );
    }
    if (!value.allowsRequests) {
      return <Note>{name} isn&apos;t taking friend requests right now.</Note>;
    }
    return (
      <Button className="min-h-11" disabled={busy} onClick={() => act({ kind: "add" })}>
        {busy ? "Sending…" : `Add ${name} as a friend`}
      </Button>
    );
  };

  return (
    <div className="flex flex-col items-start gap-2">
      {control()}
      {error ? (
        <p role="alert" className="text-sm text-[var(--danger)]">
          {error}
        </p>
      ) : null}
    </div>
  );
};
