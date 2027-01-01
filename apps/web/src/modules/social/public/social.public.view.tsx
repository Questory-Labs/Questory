import type { ReactNode } from "react";
import Link from "next/link";
import type { SharedProfile } from "@questorylabs/shared";
import { ProfileBody } from "@/components/social/ProfileBody";
import { ProfileHeader } from "@/components/social/ProfileHeader";
import { PublicFriendAction } from "./components/PublicFriendAction";
import { PublicSessionLink } from "./components/PublicSessionLink";

const PublicFrame = ({ code, children }: { code?: string; children: ReactNode }) => (
  <main className="mx-auto flex min-h-screen max-w-[1168px] flex-col px-6 pt-5 pb-12">
    <div className="flex items-center justify-between gap-4">
      <Link href="/" className="text-[22px] font-light">
        Questory
      </Link>
      <PublicSessionLink code={code} />
    </div>
    {children}
  </main>
);

export const PublicProfileView = ({
  code,
  profile,
}: {
  code: string;
  profile: SharedProfile;
}) => (
  <PublicFrame code={code}>
    <ProfileHeader profile={profile}>
      <PublicFriendAction code={code} name={profile.name} />
    </ProfileHeader>
    <ProfileBody profile={profile} empty={`${profile.name} shares more with friends.`} />
  </PublicFrame>
);

export const DeadLinkView = () => (
  <PublicFrame>
    <div className="my-auto">
      <h1 className="text-[38px] leading-[1.08] font-light tracking-[-0.035em]">
        This link doesn&apos;t work anymore
      </h1>
      <p className="mt-3 text-[var(--muted)]">
        Its owner has a new code or turned the link off. Ask them for the current one.
      </p>
      <Link href="/friends?add=1" className="btn btn-secondary mt-[22px] min-h-11">
        Enter a code
      </Link>
    </div>
  </PublicFrame>
);
