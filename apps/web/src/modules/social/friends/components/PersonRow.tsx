import type { ReactNode } from "react";
import type { SocialActivity } from "@questorylabs/shared";
import { SocialAvatar } from "@/components/social/SocialAvatar";
import { SocialCover } from "@/components/social/SocialCover";
import { activityText, SOCIAL_COLOR } from "@/lib/social";

export const PersonRow = ({
  name,
  avatarUrl,
  activity = null,
  note,
  common,
  children,
}: {
  name: string;
  avatarUrl: string | null;
  activity?: SocialActivity | null;
  note?: string;
  common?: string | null;
  children: ReactNode;
}) => {
  const status = activity ? activityText(activity) : note;
  return (
    <li className="flex min-h-[76px] flex-wrap items-center gap-x-4 gap-y-2 border-t border-white/[0.08] py-3 md:grid md:grid-cols-[48px_minmax(0,1.1fr)_minmax(0,1.5fr)_minmax(0,1fr)_auto] md:py-2">
      <SocialAvatar name={name} src={avatarUrl} />
      <div className="min-w-0 flex-1 md:contents">
        <p className="truncate text-[17px]" title={name}>
          {name}
        </p>
        <div className="flex min-w-0 items-center gap-3">
          {activity ? (
            <span className="hidden flex-none md:block">
              <SocialCover name={activity.name} src={activity.imageUrl} />
            </span>
          ) : null}
          <p
            className="min-w-0 text-sm text-[var(--muted)]"
            style={activity?.live ? { color: SOCIAL_COLOR[activity.domain] } : undefined}
          >
            {status}
          </p>
        </div>
        <p
          className={`text-sm text-[var(--muted)] ${status ? "hidden md:block" : ""}`}
        >
          {common}
        </p>
      </div>
      <div className="flex justify-end gap-1.5 md:min-w-[196px]">{children}</div>
    </li>
  );
};

export const PersonGroup = ({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: ReactNode;
  children: ReactNode;
}) => (
  <section className="mb-[38px]" aria-label={title}>
    <div className="flex flex-wrap items-baseline gap-x-2.5 pb-3">
      <h2 className="text-lg">{title}</h2>
      {hint != null ? <span className="text-sm text-[var(--muted)]">{hint}</span> : null}
    </div>
    <ul>{children}</ul>
  </section>
);
