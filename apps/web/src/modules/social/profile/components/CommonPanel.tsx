import Link from "next/link";
import { buttonVariants, Panel } from "@questorylabs/ui";
import type { FriendProfile } from "@questorylabs/shared";
import { SocialCover } from "@/components/social/SocialCover";
import { discountText, SOCIAL_LABEL } from "@/lib/social";

export const CommonPanel = ({
  profile,
}: {
  profile: Pick<FriendProfile, "userId" | "name" | "common">;
}) => {
  const { playTogether, favorites, wishlist } = profile.common;
  const lists = [
    {
      title: "Play together",
      rows: playTogether.map((item) => ({ ...item, detail: "You both own it" })),
    },
    {
      title: "Both your favorites",
      rows: favorites.map((item) => ({ ...item, detail: SOCIAL_LABEL[item.domain] })),
    },
    {
      title: "On both wishlists",
      rows: wishlist.map((item) => ({ ...item, detail: discountText(item.discountPercent) })),
    },
  ].filter((list) => list.rows.length > 0);

  return (
    <Panel wrapperClassName="mb-[34px]" className="px-[26px] py-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
        <h2 className="min-w-0 break-words text-[22px] font-light">You and {profile.name}</h2>
        <Link
          href={`/friends/profile/${profile.userId}/compare`}
          className={`${buttonVariants({ variant: "secondary" })} min-h-11`}
        >
          Compare everything
        </Link>
      </div>
      {lists.length ? (
        <div className="mt-5 grid gap-6 md:grid-cols-3">
          {lists.map((list) => (
            <div key={list.title}>
              <h3 className="text-sm text-[var(--muted)]">{list.title}</h3>
              <ul className="mt-3 flex flex-col gap-3">
                {list.rows.map((row) => (
                  <li key={row.ref} className="flex items-center gap-3">
                    <SocialCover name={row.name} src={row.imageUrl} size="md" />
                    <div className="min-w-0">
                      <p className="break-words leading-snug">{row.name}</p>
                      {row.detail ? (
                        <p className="text-sm text-[var(--muted)]">{row.detail}</p>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-3 text-[var(--muted)]">Nothing in common yet.</p>
      )}
    </Panel>
  );
};
