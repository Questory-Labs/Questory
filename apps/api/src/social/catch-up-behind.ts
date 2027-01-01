import type { CatchUpItem, SocialDomain, SocialUser } from "@questorylabs/shared";
import type { PrismaService } from "../prisma/prisma.service";
import {
  CATCH_UP_FRIENDS_PER_ITEM,
  CATCH_UP_ITEMS,
  CATCH_UP_TITLES,
  DEFAULT_EPISODE_MINUTES,
  READ_MINUTES_PER_CHAPTER,
  STATS_QUERY_LIMIT,
} from "./social.constants";

export type FriendProgress = { userId: string; value: number };

type Candidate = Omit<CatchUpItem, "friends"> & { ahead: FriendProgress[] };

type EpisodePosition = { seasonNumber: number; episodeNumber: number };

const keepHighest = (map: Map<string, number>, key: string, value: number): void => {
  map.set(key, Math.max(map.get(key) ?? 0, value));
};

const compareEpisodes = (a: EpisodePosition, b: EpisodePosition): number =>
  a.seasonNumber - b.seasonNumber || a.episodeNumber - b.episodeNumber;

export const rankBehind = (
  candidates: Candidate[],
  users: Map<string, SocialUser>,
): CatchUpItem[] =>
  candidates
    .map((item) => ({
      ...item,
      ahead: item.ahead
        .filter((friend) => friend.value > item.you && users.has(friend.userId))
        .sort((a, b) => a.value - b.value)
        .slice(0, CATCH_UP_FRIENDS_PER_ITEM),
    }))
    .filter((item) => item.ahead.length > 0)
    .sort((a, b) => gapOf(a) - gapOf(b) || a.name.localeCompare(b.name))
    .slice(0, CATCH_UP_ITEMS)
    .map(({ ahead, ...item }) => ({
      ...item,
      friends: ahead.map((friend) => ({ user: users.get(friend.userId)!, value: friend.value })),
    }));

const gapOf = (item: Candidate): number => {
  const nearest = item.ahead[0]!.value;
  return (nearest - item.you) / Math.max(item.total ?? nearest, nearest, 1);
};

export const showsBehind = async (
  prisma: PrismaService,
  userId: string,
  friendIds: string[],
  skip: string[],
): Promise<Candidate[]> => {
  if (!friendIds.length) return [];
  const dropped = await prisma.titleListState.findMany({
    where: { userId, listType: "dropped" },
    select: { titleId: true },
    take: STATS_QUERY_LIMIT,
  });
  const recent = await prisma.watchEvent.groupBy({
    by: ["titleId"],
    where: {
      userId,
      episodeId: { not: null },
      titleId: { notIn: [...skip, ...dropped.map((row) => row.titleId)] },
      title: {
        type: "show",
        watchEvents: { some: { userId: { in: friendIds }, episodeId: { not: null } } },
      },
    },
    _max: { watchedAt: true },
    orderBy: { _max: { watchedAt: "desc" } },
    take: CATCH_UP_TITLES,
  });
  const titleIds = recent.map((row) => row.titleId);
  if (!titleIds.length) return [];
  const [titles, seen] = await Promise.all([
    prisma.title.findMany({
      where: { id: { in: titleIds } },
      select: {
        id: true,
        name: true,
        displayName: true,
        posterUrl: true,
        runtimeMinutes: true,
        totalEpisodes: true,
        episodes: {
          where: { seasonNumber: { gt: 0 } },
          select: { id: true, seasonNumber: true, episodeNumber: true, runtimeMinutes: true },
        },
      },
    }),
    prisma.watchEvent.findMany({
      where: {
        userId: { in: [userId, ...friendIds] },
        titleId: { in: titleIds },
        episodeId: { not: null },
      },
      distinct: ["userId", "episodeId"],
      select: { userId: true, episodeId: true },
      take: STATS_QUERY_LIMIT,
    }),
  ]);
  const watchers = new Map<string, string[]>();
  for (const row of seen) {
    watchers.set(row.episodeId!, [...(watchers.get(row.episodeId!) ?? []), row.userId]);
  }
  return titles.flatMap((title) => {
    const episodes = [...title.episodes].sort(compareEpisodes);
    const reached = new Map<string, number>();
    episodes.forEach((episode, index) => {
      for (const watcher of watchers.get(episode.id) ?? []) {
        keepHighest(reached, watcher, index + 1);
      }
    });
    const you = reached.get(userId) ?? 0;
    if (you === 0) return [];
    reached.delete(userId);
    const ahead = [...reached].map(([id, value]) => ({ userId: id, value }));
    const nearest = Math.min(...ahead.map((f) => f.value).filter((value) => value > you));
    const minutes = Number.isFinite(nearest)
      ? episodes
          .slice(you, nearest)
          .reduce(
            (sum, episode) =>
              sum + (episode.runtimeMinutes ?? title.runtimeMinutes ?? DEFAULT_EPISODE_MINUTES),
            0,
          )
      : 0;
    return [
      {
        domain: "watch" as const,
        ref: title.id,
        name: title.displayName ?? title.name,
        imageUrl: title.posterUrl,
        unit: "episodes" as const,
        you,
        total: Math.max(title.totalEpisodes ?? 0, episodes.length),
        minutesBehind: minutes,
        ahead,
      },
    ];
  });
};

export const gamesBehind = async (
  prisma: PrismaService,
  userId: string,
  friendIds: string[],
  skip: string[],
): Promise<Candidate[]> => {
  if (!friendIds.length) return [];
  const started = { hidden: false, achievementUnlocked: { gt: 0 } };
  const mine = await prisma.libraryEntry.findMany({
    where: {
      userId,
      ...started,
      gameId: { notIn: skip },
      OR: [{ userStatus: null }, { userStatus: { notIn: ["dropped", "shelved"] } }],
      game: { libraryEntries: { some: { userId: { in: friendIds }, ...started } } },
    },
    select: {
      gameId: true,
      achievementUnlocked: true,
      achievementTotal: true,
      game: { select: { name: true, headerImage: true } },
    },
    orderBy: { lastPlayedAt: { sort: "desc", nulls: "last" } },
    take: CATCH_UP_TITLES,
  });
  if (!mine.length) return [];
  const theirs = await prisma.libraryEntry.findMany({
    where: {
      userId: { in: friendIds },
      gameId: { in: mine.map((row) => row.gameId) },
      ...started,
    },
    select: { userId: true, gameId: true, achievementUnlocked: true },
  });
  return mine.map((row) => ({
    domain: "games" as const,
    ref: row.gameId,
    name: row.game.name,
    imageUrl: row.game.headerImage,
    unit: "achievements" as const,
    you: row.achievementUnlocked!,
    total: row.achievementTotal,
    minutesBehind: null,
    ahead: theirs
      .filter((entry) => entry.gameId === row.gameId)
      .map((entry) => ({ userId: entry.userId, value: entry.achievementUnlocked! })),
  }));
};

export const readsBehind = async (
  prisma: PrismaService,
  userId: string,
  friendIds: string[],
  skip: string[],
): Promise<Candidate[]> => {
  if (!friendIds.length) return [];
  const mine = await prisma.readListState.findMany({
    where: {
      userId,
      listStatus: { in: ["reading", "repeating"] },
      progressChapters: { gt: 0 },
      readTitleId: { notIn: skip },
      readTitle: {
        listStates: { some: { userId: { in: friendIds }, progressChapters: { gt: 0 } } },
      },
    },
    select: {
      readTitleId: true,
      progressChapters: true,
      readTitle: { select: { name: true, displayName: true, coverUrl: true, chapters: true } },
    },
    orderBy: { updatedAt: "desc" },
    take: CATCH_UP_TITLES,
  });
  if (!mine.length) return [];
  const states = await prisma.readListState.findMany({
    where: {
      userId: { in: friendIds },
      readTitleId: { in: mine.map((row) => row.readTitleId) },
      progressChapters: { gt: 0 },
    },
    select: { userId: true, readTitleId: true, progressChapters: true },
  });
  const reached = new Map<string, number>();
  for (const row of mine) keepHighest(reached, row.readTitleId, row.progressChapters);
  const info = new Map(mine.map((row) => [row.readTitleId, row.readTitle]));
  return [...reached].map(([ref, you]) => {
    const title = info.get(ref)!;
    const friends = new Map<string, number>();
    for (const row of states) {
      if (row.readTitleId === ref) keepHighest(friends, row.userId, row.progressChapters);
    }
    const ahead = [...friends].map(([id, value]) => ({ userId: id, value }));
    const nearest = Math.min(...ahead.map((f) => f.value).filter((value) => value > you));
    return {
      domain: "read" as const,
      ref,
      name: title.displayName ?? title.name,
      imageUrl: title.coverUrl,
      unit: "chapters" as const,
      you,
      total: title.chapters,
      minutesBehind: Number.isFinite(nearest) ? (nearest - you) * READ_MINUTES_PER_CHAPTER : 0,
      ahead,
    };
  });
};

export const BEHIND_LOADERS: Partial<Record<SocialDomain, typeof showsBehind>> = {
  watch: showsBehind,
  games: gamesBehind,
  read: readsBehind,
};
