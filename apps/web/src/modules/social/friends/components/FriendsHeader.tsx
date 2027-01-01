"use client";

import Link from "next/link";
import { Button } from "@questorylabs/ui";
import type { AddFriendState } from "../social.friends.types";
import { AddFriendDialog } from "./AddFriendDialog";

const tabClass = (active: boolean) =>
  `inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm transition-colors ${
    active ? "bg-white/[0.12] text-white" : "!text-[var(--muted)] hover:!text-[var(--ink)]"
  }`;

export const FriendsHeader = ({
  tab,
  catchUpCount = 0,
  bare = false,
  addFriend,
}: {
  tab: "people" | "catch-up";
  catchUpCount?: number;
  bare?: boolean;
  addFriend: AddFriendState;
}) => (
  <>
    <header className="q-in flex flex-wrap items-center justify-between gap-4 pt-2 pb-[18px]">
      <h1 className="text-[clamp(34px,4vw,52px)] leading-none font-light tracking-[-0.035em]">
        Friends
      </h1>
      {bare ? null : (
        <Button className="min-h-11" onClick={addFriend.open}>
          Add friend
        </Button>
      )}
    </header>
    {bare ? null : (
      <nav aria-label="Friends" className="mb-[30px] -ml-1.5 flex gap-1">
        <Link
          href="/friends"
          aria-current={tab === "people" ? "page" : undefined}
          className={tabClass(tab === "people")}
        >
          People
        </Link>
        <Link
          href="/friends/catch-up"
          aria-current={tab === "catch-up" ? "page" : undefined}
          className={tabClass(tab === "catch-up")}
        >
          Catch up
          {catchUpCount > 0 ? <span className="font-mono text-xs">{catchUpCount}</span> : null}
        </Link>
      </nav>
    )}
    <AddFriendDialog state={addFriend} />
  </>
);
