import Link from "next/link";
import { buttonVariants } from "@questorylabs/ui";
import type { AwaySummary } from "@questorylabs/shared";
import { SocialAvatar } from "@/components/social/SocialAvatar";
import { SocialCover } from "@/components/social/SocialCover";
import { awaySentence } from "@/lib/social";

export const AwayRow = ({ summary }: { summary: AwaySummary }) => (
  <li className="grid min-h-[76px] grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-x-3 border-t border-white/[0.08] py-3.5 md:grid-cols-[48px_minmax(0,0.8fr)_minmax(0,1.6fr)_92px_auto] md:gap-x-4 md:py-2">
    <SocialAvatar name={summary.user.name} src={summary.user.avatarUrl} />
    <div className="min-w-0 md:contents">
      <p className="truncate text-[17px]" title={summary.user.name}>
        {summary.user.name}
      </p>
      <p className="text-sm text-[#c4c4c8] md:text-base">{awaySentence(summary.facts)}</p>
    </div>
    <div className="hidden justify-end gap-1.5 md:flex">
      {summary.facts.map((fact) => (
        <SocialCover key={`${fact.domain}:${fact.name}`} name={fact.name} src={fact.imageUrl} />
      ))}
    </div>
    <Link
      href={`/friends/profile/${summary.user.userId}`}
      aria-label={`${summary.user.name}'s profile`}
      className={`${buttonVariants({ variant: "secondary" })} min-h-11`}
    >
      Profile
    </Link>
  </li>
);
