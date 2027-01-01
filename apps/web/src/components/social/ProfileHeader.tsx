import type { ReactNode } from "react";
import type { SharedProfile } from "@questorylabs/shared";
import { activityText, SOCIAL_COLOR } from "@/lib/social";
import { SocialAvatar } from "./SocialAvatar";

export const ProfileHeader = ({
  profile,
  children,
}: {
  profile: SharedProfile;
  children?: ReactNode;
}) => {
  const { activity } = profile;
  return (
    <header className="flex flex-wrap items-center gap-x-[26px] gap-y-5 pt-[26px] pb-[30px]">
      <SocialAvatar name={profile.name} src={profile.avatarUrl} size="xl" />
      <div className="min-w-0 flex-[1_1_260px]">
        <h1 className="break-words text-[clamp(34px,4vw,52px)] leading-[1.05] font-light tracking-[-0.035em]">
          {profile.name}
        </h1>
        <p
          className="mt-1.5 text-[var(--muted)]"
          style={activity?.live ? { color: SOCIAL_COLOR[activity.domain] } : undefined}
        >
          {activity
            ? activityText(activity)
            : `On Questory since ${new Date(profile.memberSince).getUTCFullYear()}`}
        </p>
      </div>
      {children}
    </header>
  );
};
