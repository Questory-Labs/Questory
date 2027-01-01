import type { CatchUpItem, SocialUser } from "@questorylabs/shared";
import { SocialAvatar } from "@/components/social/SocialAvatar";
import { formatCount, SOCIAL_COLOR, spreadPositions } from "@/lib/social";

const MIN_GAP_PERCENT = 15;

export const ProgressTrack = ({
  item,
  me,
}: {
  item: CatchUpItem;
  me: Pick<SocialUser, "name" | "avatarUrl">;
}) => {
  const people = [
    { key: "you", name: me.name, avatarUrl: me.avatarUrl, value: item.you, you: true },
    ...item.friends.map(({ user, value }) => ({
      key: user.userId,
      name: user.name,
      avatarUrl: user.avatarUrl,
      value,
      you: false,
    })),
  ];
  const max = item.total ?? people[people.length - 1]!.value;
  const positions = spreadPositions(
    people.map((person) => person.value),
    max,
    MIN_GAP_PERCENT,
  );
  const summary = people
    .map((person) => `${person.you ? "You" : person.name} ${formatCount(person.value)}`)
    .join(", ");
  return (
    <div
      role="img"
      aria-label={`${summary}${item.total ? ` of ${formatCount(item.total)}` : ""} ${item.unit}`}
    >
      <div className="relative mx-[17px] h-[62px]">
        <div className="absolute inset-x-0 top-[15px] h-1 rounded-full bg-white/10" />
        <div
          className="absolute top-[15px] left-0 h-1 rounded-full"
          style={{ width: `${positions[0]}%`, background: SOCIAL_COLOR[item.domain] }}
        />
        {people.map((person, index) => (
          <div
            key={person.key}
            title={`${person.you ? "You" : person.name}: ${formatCount(person.value)}`}
            className="absolute top-0 -ml-[30px] w-[60px] text-center"
            style={{ left: `${positions[index]}%` }}
          >
            <SocialAvatar
              name={person.name}
              src={person.avatarUrl}
              size="xs"
              className="mx-auto border-[3px] border-[var(--bg-0)]"
            />
            <span
              className={`mt-1 block font-mono text-[13px] ${
                person.you ? "text-white" : "text-[var(--muted)]"
              }`}
            >
              {formatCount(person.value)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};
