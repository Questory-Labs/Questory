import type { ReactNode } from "react";
import type { ProfileSection, SharedProfile } from "@questorylabs/shared";
import { discountText, itemDetail, plural, sectionTotal, SOCIAL_COLOR, SOCIAL_LABEL } from "@/lib/social";
import { SocialCover } from "./SocialCover";
import { YearDots } from "./YearDots";

type Row = {
  ref: string;
  name: string;
  imageUrl: string | null;
  detail: string | null;
  shared: boolean;
};

const Section = ({
  title,
  total,
  color,
  rows,
}: {
  title: string;
  total: string;
  color: string;
  rows: Row[];
}) => (
  <section
    aria-label={title}
    className="grid gap-4 border-t border-white/[0.08] py-[26px] md:grid-cols-[190px_minmax(0,1fr)] md:gap-6"
  >
    <div>
      <h2 className="text-[22px] font-light" style={{ color }}>
        {title}
      </h2>
      <p className="mt-0.5 text-sm text-[var(--muted)]">{total}</p>
    </div>
    <ul className="grid gap-4 md:grid-cols-3 md:gap-6">
      {rows.map((row) => (
        <li key={row.ref} className="flex min-w-0 items-center gap-3.5">
          <SocialCover name={row.name} src={row.imageUrl} size="xl" />
          <div className="min-w-0">
            <p className="break-words leading-[1.3]">{row.name}</p>
            {row.detail ? (
              <p className="mt-0.5 text-sm text-[var(--muted)]">{row.detail}</p>
            ) : null}
            {row.shared ? (
              <p className="text-sm" style={{ color }}>
                You too
              </p>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  </section>
);

const sectionRows = (section: ProfileSection): Row[] =>
  section.items.map((item) => ({ ...item, detail: itemDetail(item, section.domain) }));

export const ProfileBody = ({
  profile,
  empty,
}: {
  profile: SharedProfile;
  empty: ReactNode;
}) => {
  const { wishlist } = profile;
  if (!profile.sections.length && !wishlist?.total) {
    return (
      <p className="border-t border-white/[0.08] py-[26px] text-[var(--muted)]">{empty}</p>
    );
  }
  return (
    <>
      <div className="mb-[26px]">
        <YearDots days={profile.days} />
      </div>
      {profile.sections.map((section) => (
        <Section
          key={section.domain}
          title={SOCIAL_LABEL[section.domain]}
          total={sectionTotal(section.total, section.unit, section.period)}
          color={SOCIAL_COLOR[section.domain]}
          rows={sectionRows(section)}
        />
      ))}
      {wishlist?.total ? (
        <Section
          title="Wishlist"
          total={plural(wishlist.total, "game", "games")}
          color="var(--ink)"
          rows={wishlist.items.map((item) => ({
            ...item,
            detail: discountText(item.discountPercent),
          }))}
        />
      ) : null}
    </>
  );
};
