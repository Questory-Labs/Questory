"use client";

import { ResourceStatus, SkeletonDetailHeader, SkeletonListRows } from "@questorylabs/ui";
import { BackLink } from "@/components/social/BackLink";
import { LoadError } from "@/components/social/LoadError";
import { PillToggle } from "@/components/social/PillToggle";
import { ProfileBody } from "@/components/social/ProfileBody";
import { ProfileHeader } from "@/components/social/ProfileHeader";
import type { ProfilePreviewViewProps } from "./social.preview.types";

const VIEWERS = [
  { value: "friend", label: "Your friends" },
  { value: "link", label: "Anyone with your link" },
] as const;

export const ProfilePreviewView = (props: Record<string, unknown>) => {
  const { viewer, setViewer, profile } = props as ProfilePreviewViewProps;
  return (
    <div className="mx-auto max-w-[1120px]">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 rounded-[26px] border border-white/[0.14] bg-white/[0.05] py-2 pr-4 pl-5">
        <p>Your profile, seen by</p>
        <div className="flex-[1_1_260px]">
          <PillToggle
            label="Who is looking"
            value={viewer}
            options={VIEWERS}
            onChange={setViewer}
          />
        </div>
        <BackLink href="/settings/profile#profile-privacy">Back to privacy</BackLink>
      </div>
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
          <LoadError
            title="Could not load your profile."
            onRetry={() => void profile.reload()}
          />
        }
      >
        {profile.value ? (
          <>
            <ProfileHeader profile={profile.value} />
            <ProfileBody
              profile={profile.value}
              empty={
                viewer === "link"
                  ? "People with your link see only your name and picture."
                  : "Your friends see only your name and picture."
              }
            />
          </>
        ) : null}
      </ResourceStatus>
    </div>
  );
};
