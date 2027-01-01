"use client";

import Link from "next/link";
import { buttonVariants, Panel, ResourceStatus, SkeletonListRows } from "@questorylabs/ui";
import { ListPager } from "@/components/ListPager";
import { LoadError } from "@/components/social/LoadError";
import { catchUpCount, commonText } from "@/lib/social";
import { AddFriendDialog } from "./components/AddFriendDialog";
import { FriendCodePanel } from "./components/FriendCodePanel";
import { FriendsHeader } from "./components/FriendsHeader";
import { PersonGroup, PersonRow } from "./components/PersonRow";
import { RequestGroup, SentGroup, SuggestionGroup } from "./components/RequestGroups";
import type { FriendsPeopleViewProps } from "./social.friends.types";

const linkClass = "!text-[var(--ink)] !underline underline-offset-4";

export const FriendsPeopleView = (props: Record<string, unknown>) => {
  const { friends, requests, suggestions, catchUp, page, setPage, addFriend, act, acting, actionError } =
    props as FriendsPeopleViewProps;
  const incoming = requests.value?.incoming ?? [];
  const outgoing = requests.value?.outgoing ?? [];
  const suggested = suggestions.value?.items ?? [];
  const settled = friends.ready && !requests.empty && !suggestions.empty;
  const nobody =
    friends.value?.total === 0 && !incoming.length && !outgoing.length && !suggested.length;
  const others = suggestions.value?.otherSteamFriends ?? 0;
  const steamLinked = suggestions.value?.steamLinked;

  const steamNote =
    steamLinked === false ? (
      <>
        On Steam?{" "}
        <Link href="/settings/connections" className={linkClass}>
          Connect it
        </Link>{" "}
        to see which friends are already here.
      </>
    ) : others > 0 ? (
      <>
        {others === 1
          ? "1 other Steam friend isn't"
          : `${others} other Steam friends aren't`}{" "}
        on Questory yet. Send them your link, or{" "}
        <Link href="/friends/steam" className={linkClass}>
          compare Steam libraries
        </Link>
        .
      </>
    ) : steamLinked ? (
      <Link href="/friends/steam" className={linkClass}>
        Compare Steam libraries
      </Link>
    ) : null;

  if (settled && nobody) {
    return (
      <div className="mx-auto max-w-[1120px]">
        <FriendsHeader tab="people" bare addFriend={{ ...addFriend, dialog: null }} />
        <Panel wrapperClassName="mx-auto mt-5 max-w-[560px]" className="px-7 py-8">
          <h2 className="text-center text-[26px] font-light">Send someone your code</h2>
          <p className="mt-1.5 mb-[18px] text-center text-[var(--muted)]">
            They ask, you accept, and you can see each other&apos;s profiles.
          </p>
          <FriendCodePanel state={addFriend} />
        </Panel>
        {addFriend.dialog === "replace" ? <AddFriendDialog state={addFriend} /> : null}
        {steamNote ? (
          <p className="mt-[22px] text-center text-sm text-[var(--muted)]">{steamNote}</p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1120px]">
      <FriendsHeader
        tab="people"
        catchUpCount={catchUpCount(catchUp.value)}
        addFriend={addFriend}
      />
      {actionError ? (
        <p role="alert" className="mb-5 text-sm text-[var(--danger)]">
          {actionError}
        </p>
      ) : null}
      {requests.failed ? (
        <p role="alert" className="mb-5 text-sm text-[var(--danger)]">
          Could not load friend requests.
        </p>
      ) : null}
      {incoming.length ? <RequestGroup requests={incoming} act={act} acting={acting} /> : null}
      <ResourceStatus
        failed={friends.failed}
        empty={friends.empty}
        loading={<SkeletonListRows count={4} />}
        error={
          <LoadError
            title="Could not load your friends."
            onRetry={() => void friends.reload()}
          />
        }
      >
        {friends.value?.items.length ? (
          <PersonGroup title="Your friends" hint={friends.value.total}>
            {friends.value.items.map((friend) => (
              <PersonRow
                key={friend.user.userId}
                name={friend.user.name}
                avatarUrl={friend.user.avatarUrl}
                activity={friend.activity}
                common={friend.common ? commonText(friend.common) : null}
              >
                <Link
                  href={`/friends/profile/${friend.user.userId}`}
                  aria-label={`${friend.user.name}'s profile`}
                  className={`${buttonVariants({ variant: "secondary" })} min-h-11`}
                >
                  Profile
                </Link>
              </PersonRow>
            ))}
          </PersonGroup>
        ) : null}
        <ListPager
          page={page}
          total={friends.value?.total ?? 0}
          pageSize={friends.value?.pageSize ?? 1}
          disabled={friends.busy}
          onPageChange={setPage}
          className="mb-8"
        />
      </ResourceStatus>
      {suggested.length ? (
        <SuggestionGroup suggestions={suggested} act={act} acting={acting} />
      ) : null}
      {suggestions.failed ? (
        <p role="alert" className="mb-5 text-sm text-[var(--danger)]">
          Could not check your Steam friends.
        </p>
      ) : null}
      {outgoing.length ? <SentGroup requests={outgoing} act={act} acting={acting} /> : null}
      {steamNote ? (
        <p className="border-t border-white/[0.08] pt-[18px] text-sm text-[var(--muted)]">
          {steamNote}
        </p>
      ) : null}
    </div>
  );
};
