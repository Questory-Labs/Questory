"use client";

import { Button, Dialog, EmptyState, ResourceStatus, SkeletonDetailHeader, SkeletonListRows } from "@questorylabs/ui";
import { BackLink } from "@/components/social/BackLink";
import { LoadError } from "@/components/social/LoadError";
import { ProfileBody } from "@/components/social/ProfileBody";
import { ProfileHeader } from "@/components/social/ProfileHeader";
import { CommonPanel } from "./components/CommonPanel";
import { RecommendDialog } from "./components/RecommendDialog";
import type { FriendProfileViewProps } from "./social.profile.types";

export const FriendProfileView = (props: Record<string, unknown>) => {
  const {
    profile,
    notFriends,
    compare,
    recommend,
    dialog,
    openRecommend,
    openRemove,
    closeDialog,
    remove,
    removing,
    removeError,
  } = props as FriendProfileViewProps;
  const friend = profile.value;

  return (
    <div className="mx-auto max-w-[1120px]">
      <BackLink href="/friends">Back to friends</BackLink>
      <ResourceStatus
        failed={profile.failed}
        empty={profile.empty}
        loading={
          <div className="flex flex-col gap-8 pt-6">
            <SkeletonDetailHeader />
            <SkeletonListRows count={3} />
          </div>
        }
        error={
          notFriends ? (
            <EmptyState
              title="You're not friends with this person"
              description="Profiles open up once you've both said yes."
            />
          ) : (
            <LoadError
              title="Could not load this profile."
              onRetry={() => void profile.reload()}
            />
          )
        }
      >
        {friend ? (
          <>
            <ProfileHeader profile={friend}>
              <div className="flex flex-wrap gap-1.5">
                <Button className="min-h-11" onClick={openRecommend}>
                  Recommend something
                </Button>
                <Button className="min-h-11" variant="ghost" onClick={openRemove}>
                  Remove
                </Button>
              </div>
            </ProfileHeader>
            <CommonPanel profile={friend} />
            <ProfileBody
              profile={friend}
              empty={`${friend.name} isn't sharing anything with friends right now.`}
            />
            <RecommendDialog
              open={dialog === "recommend"}
              onClose={closeDialog}
              friendName={friend.name}
              compare={compare}
              recommend={recommend}
            />
            <Dialog
              open={dialog === "remove"}
              onClose={closeDialog}
              title={`Remove ${friend.name}?`}
              size="lg"
            >
              <p className="text-[#c4c4c8]">
                You stop seeing each other&apos;s profiles. {friend.name} isn&apos;t told, and a
                Steam friendship isn&apos;t affected.
              </p>
              {removeError ? (
                <p role="alert" className="mt-3 text-sm text-[var(--danger)]">
                  {removeError}
                </p>
              ) : null}
              <div className="mt-[22px] flex flex-wrap justify-end gap-2">
                <Button className="min-h-11" variant="secondary" onClick={closeDialog}>
                  Keep friend
                </Button>
                <Button className="min-h-11" variant="danger" disabled={removing} onClick={remove}>
                  {removing ? "Removing…" : "Remove friend"}
                </Button>
              </div>
            </Dialog>
          </>
        ) : null}
      </ResourceStatus>
    </div>
  );
};
