"use client";

import type { ReactNode } from "react";
import { Button, ResourceStatus, SkeletonListRows } from "@questorylabs/ui";
import type { FriendRecommendation } from "@questorylabs/shared";
import { LoadError } from "@/components/social/LoadError";
import { SocialCover } from "@/components/social/SocialCover";
import { catchUpCount, sinceLabel } from "@/lib/social";
import { FriendsHeader } from "../friends/components/FriendsHeader";
import { AwayRow } from "./components/AwayRow";
import { BehindRow } from "./components/BehindRow";
import type { CatchUpViewProps } from "./social.catch-up.types";

const Block = ({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) => (
  <section aria-label={title} className="mb-11">
    <div className="flex flex-wrap items-baseline gap-x-2.5 pb-3">
      <h2 className="text-lg">{title}</h2>
      {hint ? <span className="text-sm text-[var(--muted)]">{hint}</span> : null}
    </div>
    {children}
  </section>
);

const Quiet = ({ children }: { children: ReactNode }) => (
  <p className="border-t border-white/[0.08] py-[22px] text-[var(--muted)]">{children}</p>
);

const RecommendationRow = ({
  recommendation,
  busy,
  onDismiss,
}: {
  recommendation: FriendRecommendation;
  busy: boolean;
  onDismiss: () => void;
}) => (
  <li className="flex items-center gap-4 border-t border-white/[0.08] py-4">
    <SocialCover name={recommendation.name} src={recommendation.imageUrl} size="lg" />
    <div className="min-w-0 flex-1">
      <p className="text-[17px]">{recommendation.name}</p>
      <p className="text-sm text-[var(--muted)]">From {recommendation.from.name}</p>
      {recommendation.note ? (
        <p className="mt-1 break-words text-[#c4c4c8]">{recommendation.note}</p>
      ) : null}
    </div>
    <Button
      className="min-h-11"
      variant="ghost"
      disabled={busy}
      aria-label={`Dismiss ${recommendation.name}`}
      onClick={onDismiss}
    >
      Dismiss
    </Button>
  </li>
);

export const CatchUpView = (props: Record<string, unknown>) => {
  const {
    catchUp,
    me,
    addFriend,
    goal,
    isHidden,
    hide,
    unhide,
    dismiss,
    dismissing,
    actionError,
  } = props as CatchUpViewProps;
  const data = catchUp.value;
  const count = data
    ? catchUpCount({ ...data, behind: data.behind.filter((item) => !isHidden(item)) })
    : 0;

  return (
    <div className="mx-auto max-w-[1120px]">
      <FriendsHeader tab="catch-up" catchUpCount={count} addFriend={addFriend} />
      {actionError ? (
        <p role="alert" className="mb-5 text-sm text-[var(--danger)]">
          {actionError}
        </p>
      ) : null}
      <ResourceStatus
        failed={catchUp.failed}
        empty={catchUp.empty}
        loading={<SkeletonListRows count={4} />}
        error={
          <LoadError
            title="Could not load what your friends are up to."
            onRetry={() => void catchUp.reload()}
          />
        }
      >
        {data ? (
          <>
            {data.recommendations.length ? (
              <Block title="Recommended to you">
                <ul>
                  {data.recommendations.map((recommendation) => (
                    <RecommendationRow
                      key={recommendation.id}
                      recommendation={recommendation}
                      busy={dismissing}
                      onDismiss={() => dismiss(recommendation.id)}
                    />
                  ))}
                </ul>
              </Block>
            ) : null}
            <Block
              title="Friends are ahead of you"
              hint="Closest first. No spoilers, only how far they are"
            >
              {data.behind.length ? (
                <ul>
                  {data.behind.map((item) => (
                    <BehindRow
                      key={`${item.domain}:${item.ref}`}
                      item={item}
                      me={me}
                      goal={goal}
                      hidden={isHidden(item)}
                      onHide={() => hide(item)}
                      onUnhide={() => unhide(item)}
                    />
                  ))}
                </ul>
              ) : (
                <Quiet>You&apos;re level with everyone.</Quiet>
              )}
            </Block>
            <Block title="While you were away" hint={sinceLabel(data.since)}>
              {data.away.length ? (
                <ul>
                  {data.away.map((summary) => (
                    <AwayRow key={summary.user.userId} summary={summary} />
                  ))}
                </ul>
              ) : (
                <Quiet>Nothing new from your friends.</Quiet>
              )}
            </Block>
          </>
        ) : null}
      </ResourceStatus>
    </div>
  );
};
