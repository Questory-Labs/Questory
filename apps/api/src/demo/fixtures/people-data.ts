import type { ProfileDay, SocialDomain, SocialItem, SocialUser } from "@questorylabs/shared";
import { SOCIAL_DOMAINS } from "@questorylabs/shared";
import { gameId } from "./games-catalog";
import { DEMO_ARTISTS } from "./music-catalog";
import { findReadTitle } from "./read-catalog";
import {
  FRIEND_LIBRARIES,
  NOVA,
  QUILL,
  VIEWER_USER_ID,
  VIEWER_WISHLIST,
  requireGame,
  viewerLibrary,
} from "./social-data";
import { DEMO_FRIENDS, daysAgo, steamHeaderUrl } from "./helpers";
import { findWatchTitle } from "./watch-catalog";
import { seeded } from "./watch-read-shared";

export type DemoPerson = {
  user: SocialUser;
  sinceDays: number;
  wishlist: readonly number[];
  top: Record<SocialDomain, SocialItem[]>;
  totals: Record<SocialDomain, number>;
};

const YEAR_DAYS = 365;
const ACTIVE_SHARE = 0.72;

export const gameItem = (appId: number, minutes: number): SocialItem => {
  const game = requireGame(appId);
  return {
    ref: gameId(appId),
    name: game.name,
    imageUrl: steamHeaderUrl(appId),
    value: minutes,
    unit: "minutes",
    rating: null,
  };
};

export const artistItem = (name: string, plays: number): SocialItem => {
  const artist = DEMO_ARTISTS.find((row) => row.name === name) ?? DEMO_ARTISTS[0]!;
  return {
    ref: artist.id,
    name: artist.name,
    imageUrl: null,
    value: plays,
    unit: "plays",
    rating: null,
  };
};

export const watchItem = (slug: string, value: number, rating: number | null = null): SocialItem => {
  const title = findWatchTitle(`demo-title-${slug}`);
  return {
    ref: `demo-title-${slug}`,
    name: title?.name ?? slug,
    imageUrl: null,
    value,
    unit: title?.type === "movie" ? "minutes" : "episodes",
    rating,
  };
};

export const readItem = (slug: string, chapters: number): SocialItem => {
  const ref = `demo-read-${slug}`;
  return {
    ref,
    name: findReadTitle(ref)?.name ?? slug,
    imageUrl: null,
    value: chapters,
    unit: "chapters",
    rating: null,
  };
};

const libraryItems = (library: Iterable<[number, number]>): SocialItem[] =>
  [...library]
    .filter(([, minutes]) => minutes > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([appId, minutes]) => gameItem(appId, minutes));

const ARTIST_NAMES = DEMO_ARTISTS.map((artist) => artist.name);

export const VIEWER: DemoPerson = {
  user: { userId: VIEWER_USER_ID, name: "You", avatarUrl: null },
  sinceDays: 0,
  wishlist: VIEWER_WISHLIST,
  top: {
    games: libraryItems(viewerLibrary().map((game) => [game.appId, game.minutes])),
    music: [
      artistItem(ARTIST_NAMES[0]!, 1204),
      artistItem(ARTIST_NAMES[1]!, 866),
      artistItem(ARTIST_NAMES[3]!, 410),
    ],
    watch: [
      watchItem("severance", 14, 10),
      watchItem("the-bear", 28, 9),
      watchItem("past-lives", 106, 9),
    ],
    read: [readItem("berserk", 320), readItem("vagabond", 200), readItem("monster", 162)],
  },
  totals: { games: 29_160, music: 9_100, watch: 13_860, read: 1_120 },
};

const person = (
  userId: string,
  friend: (typeof DEMO_FRIENDS)[number],
  rest: Omit<DemoPerson, "user" | "top"> & { top: Omit<DemoPerson["top"], "games"> },
): DemoPerson => ({
  ...rest,
  user: { userId, name: friend.personaName, avatarUrl: null },
  top: { ...rest.top, games: libraryItems(FRIEND_LIBRARIES.get(friend.steamId) ?? []) },
});

export const PEOPLE: DemoPerson[] = [
  person("demo-friend-nova", NOVA!, {
    sinceDays: 140,
    wishlist: [1091500, 427520],
    top: {
      music: [
        artistItem(ARTIST_NAMES[0]!, 842),
        artistItem(ARTIST_NAMES[2]!, 610),
        artistItem(ARTIST_NAMES[1]!, 488),
      ],
      watch: [
        watchItem("severance", 19, 9),
        watchItem("the-bear", 28, 8),
        watchItem("perfect-blue", 81, 9),
      ],
      read: [readItem("vagabond", 212), readItem("dorohedoro", 96)],
    },
    totals: { games: 36_720, music: 12_400, watch: 11_280, read: 308 },
  }),
  person("demo-friend-quill", QUILL!, {
    sinceDays: 62,
    wishlist: [1426210, 427520],
    top: {
      music: [artistItem(ARTIST_NAMES[3]!, 930), artistItem(ARTIST_NAMES[4]!, 402)],
      watch: [watchItem("severance", 17, 10), watchItem("parasite", 132, 10)],
      read: [readItem("vagabond", 327), readItem("chainsaw-man", 180)],
    },
    totals: { games: 30_660, music: 5_240, watch: 7_320, read: 540 },
  }),
];

export const findPerson = (userId: string | undefined): DemoPerson =>
  PEOPLE.find((row) => row.user.userId === userId) ?? PEOPLE[0]!;

export const demoDays = (seed: string): ProfileDay[] => {
  const next = seeded(seed);
  const days: ProfileDay[] = [];
  for (let back = YEAR_DAYS - 1; back >= 0; back -= 1) {
    const [active, domain, level] = [next(), next(), next()];
    if (active > ACTIVE_SHARE) continue;
    days.push({
      date: daysAgo(back).slice(0, 10),
      domain: SOCIAL_DOMAINS[Math.floor(domain * SOCIAL_DOMAINS.length)] ?? "games",
      level: Math.min(4, 1 + Math.floor(level * 4)),
    });
  }
  return days;
};
