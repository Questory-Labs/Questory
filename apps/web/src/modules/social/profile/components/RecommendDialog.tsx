"use client";

import { useId, useState } from "react";
import { Button, Dialog, ResourceStatus, Skeleton } from "@questorylabs/ui";
import { SOCIAL_NOTE_MAX, type ProfileCompare, type UntriedItem } from "@questorylabs/shared";
import type { UseResourceResult } from "@questorylabs/qhttp/react";
import { LoadError } from "@/components/social/LoadError";
import { SocialCover } from "@/components/social/SocialCover";
import type { RecommendState } from "@/hooks/useRecommend";

const keyOf = (item: UntriedItem) => `${item.domain}:${item.ref}`;

const Picker = ({
  friendName,
  items,
  recommend,
}: {
  friendName: string;
  items: UntriedItem[];
  recommend: RecommendState;
}) => {
  const noteId = useId();
  const [picked, setPicked] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const selected = items.find((item) => keyOf(item) === picked) ?? items[0];
  if (!selected) {
    return (
      <p className="text-[var(--muted)]">
        {friendName} has already tried everything you love, or keeps those sections private.
      </p>
    );
  }
  const sent = recommend.isSent(selected);
  return (
    <>
      <p className="text-sm text-[var(--muted)]">
        From what you&apos;ve loved and {friendName} hasn&apos;t tried
      </p>
      <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {items.map((item) => {
          const active = item === selected;
          return (
            <button
              key={keyOf(item)}
              type="button"
              aria-pressed={active}
              onClick={() => setPicked(keyOf(item))}
              className={`rounded-[20px] border-2 p-1.5 pb-2.5 text-left ${
                active ? "border-[var(--ink)]" : "border-transparent"
              }`}
            >
              <SocialCover name={item.name} src={item.imageUrl} size="fill" />
              <span className="mx-1 mt-2 block break-words text-sm">{item.name}</span>
            </button>
          );
        })}
      </div>
      <label htmlFor={noteId} className="mt-[18px] block text-sm text-[var(--muted)]">
        Add a note, if you like
      </label>
      <input
        id={noteId}
        value={note}
        maxLength={SOCIAL_NOTE_MAX}
        autoComplete="off"
        onChange={(event) => setNote(event.target.value)}
        className="mt-2 min-h-[46px] w-full rounded-full border border-white/[0.14] bg-black/30 px-4 text-base"
      />
      <div className="mt-[18px] flex flex-wrap items-center justify-between gap-3">
        <p
          role="status"
          className={`min-w-0 flex-[1_1_180px] text-sm ${
            recommend.error ? "text-[#ff9c9c]" : "text-[var(--muted)]"
          }`}
        >
          {recommend.error ??
            (sent
              ? `Sent ${selected.name}.`
              : `${friendName} gets a notification and sees it in Catch up.`)}
        </p>
        <Button
          className="min-h-11"
          disabled={recommend.busy || sent}
          onClick={() =>
            recommend.send({ domain: selected.domain, ref: selected.ref, note: note.trim() })
          }
        >
          {recommend.busy ? "Sending…" : sent ? "Sent" : "Send"}
        </Button>
      </div>
    </>
  );
};

export const RecommendDialog = ({
  open,
  onClose,
  friendName,
  compare,
  recommend,
}: {
  open: boolean;
  onClose: () => void;
  friendName: string;
  compare: UseResourceResult<ProfileCompare>;
  recommend: RecommendState;
}) => (
  <Dialog
    open={open}
    onClose={onClose}
    title="Recommend something"
    size="lg"
    className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
  >
    <ResourceStatus
      failed={compare.failed}
      empty={compare.empty}
      loading={<Skeleton className="h-64 w-full" />}
      error={
        <LoadError title="Could not load your picks." onRetry={() => void compare.reload()} />
      }
    >
      <Picker
        friendName={friendName}
        items={compare.value?.youLove ?? []}
        recommend={recommend}
      />
    </ResourceStatus>
  </Dialog>
);
