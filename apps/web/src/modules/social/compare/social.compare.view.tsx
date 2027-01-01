"use client";

import type { ReactNode } from "react";
import { Button, EmptyState, ResourceStatus, SkeletonListRows } from "@questorylabs/ui";
import type { CompareDomain, CompareItem, SocialPeriod, UntriedItem } from "@questorylabs/shared";
import { BackLink } from "@/components/social/BackLink";
import { LoadError } from "@/components/social/LoadError";
import { PillToggle } from "@/components/social/PillToggle";
import { SocialAvatar } from "@/components/social/SocialAvatar";
import { SocialCover } from "@/components/social/SocialCover";
import { compactUnit, itemDetail, SOCIAL_COLOR, SOCIAL_LABEL, unitHeading } from "@/lib/social";
import type { CompareViewProps } from "./social.compare.types";

const PERIODS = [
  { value: "year", label: "Past year" },
  { value: "all", label: "All time" },
] as const;

const totalClass = "text-[clamp(26px,3vw,38px)] font-extralight tracking-[-0.03em]";

const Bar = ({ share, color, end }: { share: number; color: string; end?: boolean }) => (
  <div className={`flex h-2 flex-1 rounded-full bg-white/[0.05] ${end ? "justify-end" : ""}`}>
    <div className="h-2 rounded-full" style={{ width: `${share * 100}%`, background: color }} />
  </div>
);

const ItemRow = ({
  item,
  color,
  friendName,
}: {
  item: CompareItem;
  color: string;
  friendName: string;
}) => {
  const top = Math.max(item.you, item.friend, 1);
  return (
    <li className="grid grid-cols-2 items-center gap-x-3.5 gap-y-2.5 py-3 md:grid-cols-[minmax(0,1fr)_236px_minmax(0,1fr)] md:gap-x-[22px] md:py-2">
      <div className="order-2 flex items-center gap-2 md:order-1 md:gap-3">
        <span className="font-mono text-sm whitespace-nowrap md:min-w-[52px]">
          <span className="sr-only">You: </span>
          {compactUnit(item.you, item.unit)}
        </span>
        <Bar share={item.you / top} color="var(--ink)" end />
      </div>
      <div className="order-1 col-span-2 flex min-w-0 items-center gap-3 md:order-2 md:col-span-1">
        <SocialCover name={item.name} src={item.imageUrl} />
        <p className="min-w-0 break-words leading-snug">{item.name}</p>
      </div>
      <div className="order-3 flex items-center gap-2 md:gap-3">
        <Bar share={item.friend / top} color={color} />
        <span className="text-right font-mono text-sm whitespace-nowrap md:min-w-[52px]">
          <span className="sr-only">{friendName}: </span>
          {compactUnit(item.friend, item.unit)}
        </span>
      </div>
    </li>
  );
};

const DomainBlock = ({
  compared,
  period,
  friendName,
}: {
  compared: CompareDomain;
  period: SocialPeriod;
  friendName: string;
}) => {
  const { total, items } = compared[period];
  const color = SOCIAL_COLOR[compared.domain];
  return (
    <section
      aria-label={SOCIAL_LABEL[compared.domain]}
      className="border-t border-white/[0.08] pt-6 pb-5"
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-baseline gap-3">
        <p className={totalClass}>
          <span className="sr-only">You: </span>
          {compactUnit(total.you, compared.unit)}
        </p>
        <div className="text-center">
          <h2 className="text-xl" style={{ color }}>
            {SOCIAL_LABEL[compared.domain]}
          </h2>
          <p className="text-sm text-[var(--muted)]">{unitHeading(compared.unit)}</p>
        </div>
        <p className={`${totalClass} text-right`} style={{ color }}>
          <span className="sr-only">{friendName}: </span>
          {compactUnit(total.friend, compared.unit)}
        </p>
      </div>
      {items.length ? (
        <ul className="mt-3.5">
          {items.map((item) => (
            <ItemRow key={item.ref} item={item} color={color} friendName={friendName} />
          ))}
        </ul>
      ) : (
        <p className="mt-3.5 text-center text-sm text-[var(--muted)]">
          Nothing you both had time for{period === "year" ? " in the past year" : ""}.
        </p>
      )}
    </section>
  );
};

const UntriedList = ({
  title,
  items,
  action,
}: {
  title: string;
  items: UntriedItem[];
  action: (item: UntriedItem) => ReactNode;
}) =>
  items.length ? (
    <section aria-label={title}>
      <h2 className="text-lg">{title}</h2>
      <ul className="mt-3.5">
        {items.map((item) => (
          <li key={`${item.domain}:${item.ref}`} className="flex items-center gap-3.5 py-2">
            <SocialCover name={item.name} src={item.imageUrl} size="lg" />
            <div className="min-w-0 flex-1">
              <p className="break-words leading-snug">{item.name}</p>
              <p className="text-sm text-[var(--muted)]">{itemDetail(item, item.domain)}</p>
            </div>
            {action(item)}
          </li>
        ))}
      </ul>
    </section>
  ) : null;

export const CompareView = (props: Record<string, unknown>) => {
  const { friendId, compare, notFriends, me, period, setPeriod, recommend, goal } =
    props as CompareViewProps;
  const data = compare.value;
  const friend = data?.friend;
  const error = recommend.error ?? goal.error;

  return (
    <div className="mx-auto max-w-[1120px]">
      <BackLink href={`/friends/profile/${friendId}`}>
        {friend ? `Back to ${friend.name}` : "Back"}
      </BackLink>
      <ResourceStatus
        failed={compare.failed}
        empty={compare.empty}
        loading={<SkeletonListRows className="pt-6" count={6} />}
        error={
          notFriends ? (
            <EmptyState
              title="You're not friends with this person"
              description="You can compare once you've both said yes."
            />
          ) : (
            <LoadError
              title="Could not load the comparison."
              onRetry={() => void compare.reload()}
            />
          )
        }
      >
        {data && friend ? (
          <>
            <header className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 pt-[22px] pb-6">
              <SocialAvatar name={me.name} src={me.avatarUrl} size="lg" />
              <h1 className="break-words text-center text-[clamp(26px,4vw,52px)] leading-[1.05] font-light tracking-[-0.035em]">
                You and {friend.name}
              </h1>
              <SocialAvatar name={friend.name} src={friend.avatarUrl} size="lg" />
            </header>
            {data.domains.length ? (
              <>
                <div className="flex justify-center pb-[30px]">
                  <PillToggle
                    label="Time span"
                    value={period}
                    options={PERIODS}
                    onChange={setPeriod}
                  />
                </div>
                {data.domains.map((compared) => (
                  <DomainBlock
                    key={compared.domain}
                    compared={compared}
                    period={period}
                    friendName={friend.name}
                  />
                ))}
              </>
            ) : (
              <p className="border-t border-white/[0.08] py-8 text-center text-[var(--muted)]">
                There&apos;s nothing to compare yet.
              </p>
            )}
            {error ? (
              <p role="alert" className="mb-4 text-sm text-[var(--danger)]">
                {error}
              </p>
            ) : null}
            {data.friendLoves.length || data.youLove.length ? (
              <div className="grid gap-x-12 gap-y-6 border-t border-white/[0.08] pt-[30px] md:grid-cols-2">
                <UntriedList
                  title={`${friend.name} loves, you haven't tried`}
                  items={data.friendLoves}
                  action={(item) => {
                    if (!goal.enabled) return null;
                    const set = goal.isSet(item);
                    return (
                      <Button
                        className="min-h-11"
                        variant={set ? "ghost" : "secondary"}
                        disabled={goal.busy}
                        aria-label={set ? `Undo goal for ${item.name}` : `Make ${item.name} a goal`}
                        onClick={() => goal.toggle(item)}
                      >
                        {set ? "Goal set. Undo" : "Make it a goal"}
                      </Button>
                    );
                  }}
                />
                <UntriedList
                  title={`You love, ${friend.name} hasn't tried`}
                  items={data.youLove}
                  action={(item) => {
                    const sent = recommend.isSent(item);
                    return (
                      <Button
                        className="min-h-11"
                        variant={sent ? "ghost" : "secondary"}
                        disabled={sent || recommend.busy}
                        aria-label={`${sent ? "Sent" : "Recommend"} ${item.name}`}
                        onClick={() => recommend.send({ domain: item.domain, ref: item.ref })}
                      >
                        {sent ? "Sent" : "Recommend"}
                      </Button>
                    );
                  }}
                />
              </div>
            ) : null}
            <p className="mt-[26px] text-sm text-[var(--muted)]">
              Only sections {friend.name} shares with friends are compared.
            </p>
          </>
        ) : null}
      </ResourceStatus>
    </div>
  );
};
