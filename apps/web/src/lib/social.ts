import type {
  AwayFact,
  CatchUpItem,
  CatchUpResponse,
  GoalCreate,
  QuestoryFriend,
  SocialActivity,
  SocialDomain,
  SocialItem,
  SocialPeriod,
  SocialUnit,
} from "@questorylabs/shared";

const LOCALE = "en-US";
const DAY_MS = 86_400_000;

export const SOCIAL_LABEL: Record<SocialDomain, string> = {
  games: "Games",
  music: "Music",
  watch: "Watch",
  read: "Read",
};

export const SOCIAL_COLOR: Record<SocialDomain, string> = {
  games: "var(--games)",
  music: "var(--music)",
  watch: "var(--watch)",
  read: "var(--read)",
};

const LIVE_VERB: Record<SocialDomain, string> = {
  games: "Playing",
  music: "Listening to",
  watch: "Watching",
  read: "Reading",
};

const PAST_VERB: Record<SocialDomain, string> = {
  games: "Played",
  music: "Listened to",
  watch: "Watched",
  read: "Read",
};

const COMMON_NOUN: Record<SocialDomain, [string, string]> = {
  games: ["game", "games"],
  music: ["artist", "artists"],
  watch: ["title", "titles"],
  read: ["series", "series"],
};

export const SOCIAL_RESOURCE = {
  code: ["social", "code"],
  friends: ["social", "friends"],
  requests: ["social", "requests"],
  suggestions: ["social", "suggestions"],
  catchUp: ["social", "catch-up"],
  relationship: ["social", "relationship"],
  preview: ["social", "preview"],
} as const;

export const formatCount = (value: number): string => Math.round(value).toLocaleString(LOCALE);

export const plural = (count: number, one: string, many: string): string =>
  `${formatCount(count)} ${count === 1 ? one : many}`;

const hoursOf = (minutes: number): number => {
  const hours = minutes / 60;
  return hours < 10 ? Math.round(hours * 10) / 10 : Math.round(hours);
};

export const formatMinutes = (minutes: number): string => {
  if (minutes < 60) return plural(Math.round(minutes), "minute", "minutes");
  const hours = hoursOf(minutes);
  return `${hours.toLocaleString(LOCALE)} ${hours === 1 ? "hour" : "hours"}`;
};

export const formatUnit = (value: number, unit: SocialUnit): string => {
  if (unit === "minutes") return formatMinutes(value);
  if (unit === "plays") return plural(value, "play", "plays");
  if (unit === "episodes") return plural(value, "episode", "episodes");
  return plural(value, "chapter", "chapters");
};

export const compactUnit = (value: number, unit: SocialUnit): string => {
  if (unit === "episodes") return `${formatCount(value)} ep`;
  if (unit !== "minutes") return formatCount(value);
  if (value > 0 && value < 60) return `${Math.round(value)}m`;
  return hoursOf(value).toLocaleString(LOCALE);
};

export const unitHeading = (unit: SocialUnit): string => {
  if (unit === "minutes") return "hours";
  return unit === "plays" ? "listens" : unit;
};

export const itemDetail = (
  item: Pick<SocialItem, "value" | "unit" | "rating">,
  domain: SocialDomain,
): string => {
  if (domain === "watch" && item.unit === "minutes") {
    return item.rating == null ? "Watched" : `Rated ${item.rating.toLocaleString(LOCALE)}`;
  }
  return formatUnit(item.value, item.unit);
};

export const sectionTotal = (total: number, unit: SocialUnit, period: SocialPeriod): string => {
  const amount = unit === "plays" ? plural(total, "listen", "listens") : formatUnit(total, unit);
  return period === "year" ? `${amount} in the past year` : `${amount} in total`;
};

export const relativeDay = (iso: string, now = new Date()): string => {
  const at = new Date(iso);
  const start = (date: Date) =>
    new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Math.round((start(now) - start(at)) / DAY_MS);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 7) return `on ${at.toLocaleDateString(LOCALE, { weekday: "long" })}`;
  return `on ${at.toLocaleDateString(LOCALE, {
    month: "long",
    day: "numeric",
    ...(at.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  })}`;
};

export const sinceLabel = (iso: string, now = new Date()): string => {
  const day = relativeDay(iso, now).replace(/^on /, "");
  return `Since ${day === "today" ? "earlier today" : day}`;
};

export const activityText = (activity: SocialActivity, now = new Date()): string =>
  activity.live
    ? `${LIVE_VERB[activity.domain]} ${activity.name}`
    : `${PAST_VERB[activity.domain]} ${activity.name} ${relativeDay(activity.at, now)}`;

export const commonText = (common: NonNullable<QuestoryFriend["common"]>): string =>
  `${plural(common.count, ...COMMON_NOUN[common.domain])} in common`;

const SINGULAR: Record<CatchUpItem["unit"], string> = {
  episodes: "episode",
  achievements: "achievement",
  chapters: "chapter",
};

export const behindText = (item: CatchUpItem): string => {
  const nearest = item.friends[0];
  if (!nearest) return "";
  const gap = nearest.value - item.you;
  return `${plural(gap, SINGULAR[item.unit], item.unit)} behind ${nearest.user.name}`;
};

export const catchUpTime = (item: CatchUpItem): string | null => {
  if (item.minutesBehind != null && item.minutesBehind > 0) {
    return `About ${formatMinutes(item.minutesBehind)} to catch up`;
  }
  const nearest = item.friends[0];
  const left = item.total != null && nearest ? item.total - nearest.value : 0;
  return left > 0 ? `${formatCount(left)} left after that` : null;
};

const awayPhrase = (fact: AwayFact): string => {
  if (fact.domain === "games") return `played ${formatMinutes(fact.value)} of ${fact.name}`;
  if (fact.domain === "music") {
    return `listened ${plural(fact.value, "time", "times")}, mostly to ${fact.name}`;
  }
  if (fact.domain === "watch" && fact.unit === "minutes") return `watched ${fact.name}`;
  const verb = fact.domain === "watch" ? "watched" : "read";
  return `${verb} ${formatUnit(fact.value, fact.unit)} of ${fact.name}`;
};

export const awaySentence = (facts: AwayFact[]): string => {
  const text = facts.map(awayPhrase).join(" and ");
  return text.charAt(0).toUpperCase() + text.slice(1);
};

export const discountText = (percent: number | null): string | null =>
  percent ? `${Math.round(percent)}% off` : null;

export const spreadPositions = (values: number[], max: number, minGap: number): number[] => {
  const positions = values.map((value) => Math.min(100, (value / Math.max(max, 1)) * 100));
  for (let i = 1; i < positions.length; i++) {
    positions[i] = Math.max(positions[i]!, positions[i - 1]! + minGap);
  }
  for (let i = positions.length - 1; i >= 0; i--) {
    const limit = i === positions.length - 1 ? 100 : positions[i + 1]! - minGap;
    positions[i] = Math.max(0, Math.min(positions[i]!, limit));
  }
  return positions;
};

export type GoalSource = {
  domain: SocialDomain;
  ref: string;
  name: string;
  unit?: CatchUpItem["unit"] | SocialUnit;
  minutes?: number | null;
  targetValue?: number | null;
};

const goalKind = ({ domain, unit }: GoalSource): string => {
  if (domain === "games") return "game";
  if (domain === "music") return "artist";
  if (domain === "read") return "manga";
  return unit === "minutes" ? "movie" : "show";
};

export const goalFrom = (source: GoalSource, tz: string): GoalCreate => {
  const kind = goalKind(source);
  return {
    kind,
    name: source.name,
    domain: source.domain,
    targetRef: `${kind}:${source.ref}`,
    estimatedMinutes: source.minutes ?? null,
    targetValue: source.targetValue ?? null,
    timeframe: "week",
    tz,
  };
};

export const catchUpCount = (
  data: Pick<CatchUpResponse, "behind" | "recommendations"> | undefined,
): number => (data?.behind?.length ?? 0) + (data?.recommendations?.length ?? 0);
