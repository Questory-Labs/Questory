import type { AwayFact, SocialDomain } from "@questorylabs/shared";
import { MAX_SESSION_MINUTES } from "../games/rewind/games-rewind-stats";
import type { PrismaService } from "../prisma/prisma.service";
import {
  DEFAULT_EPISODE_MINUTES,
  DEFAULT_MOVIE_MINUTES,
  MUSIC_MINUTES_PER_PLAY,
  QUERY_CHUNK,
  READ_MINUTES_PER_CHAPTER,
  STATS_QUERY_LIMIT,
} from "./social.constants";
import { chunked } from "./social.util";
import { addTo } from "./stats/stats.util";

const MIN_GAME_MINUTES = 10;

export type WeightedFact = { userId: string; minutes: number; fact: AwayFact };

type Loader = (prisma: PrismaService, userIds: string[], since: Date) => Promise<WeightedFact[]>;

const SEPARATOR = "\n";
const keyOf = (userId: string, ref: string) => `${userId}${SEPARATOR}${ref}`;
const splitKey = (key: string) => key.split(SEPARATOR) as [string, string];

const games: Loader = async (prisma, userIds, since) => {
  const [sessions, snapshots, baselines, hidden] = await Promise.all([
    prisma.playSession.findMany({
      where: { userId: { in: userIds }, endedAt: { gte: since }, gameId: { not: null } },
      select: { userId: true, gameId: true, durationSecs: true },
      take: STATS_QUERY_LIMIT,
    }),
    prisma.playActivitySnapshot.groupBy({
      by: ["userId", "gameId"],
      where: { userId: { in: userIds }, observedAt: { gte: since } },
      _min: { playtimeForever: true },
      _max: { playtimeForever: true },
    }),
    prisma.playActivitySnapshot.groupBy({
      by: ["userId", "gameId"],
      where: { userId: { in: userIds }, observedAt: { lt: since } },
      _max: { playtimeForever: true },
    }),
    prisma.libraryEntry.findMany({
      where: { userId: { in: userIds }, hidden: true },
      select: { userId: true, gameId: true },
    }),
  ]);
  const baseline = new Map(
    baselines.map((row) => [keyOf(row.userId, row.gameId), row._max.playtimeForever]),
  );
  const minutes = new Map<string, number>();
  for (const row of sessions) {
    addTo(
      minutes,
      keyOf(row.userId, row.gameId!),
      Math.min(Math.round(row.durationSecs / 60), MAX_SESSION_MINUTES),
    );
  }
  for (const row of snapshots) {
    const key = keyOf(row.userId, row.gameId);
    const before = baseline.get(key) ?? row._min.playtimeForever ?? 0;
    const delta = (row._max.playtimeForever ?? 0) - before;
    minutes.set(key, Math.max(minutes.get(key) ?? 0, delta));
  }
  for (const row of hidden) minutes.delete(keyOf(row.userId, row.gameId));
  const played = [...minutes].filter(([, value]) => value >= MIN_GAME_MINUTES);
  const info = new Map<string, { name: string; headerImage: string | null }>();
  for (const ids of chunked([...new Set(played.map(([key]) => splitKey(key)[1]))], QUERY_CHUNK)) {
    const rows = await prisma.game.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true, headerImage: true },
    });
    for (const row of rows) info.set(row.id, row);
  }
  return played.flatMap(([key, value]) => {
    const [userId, gameId] = splitKey(key);
    const game = info.get(gameId);
    if (!game) return [];
    return [
      {
        userId,
        minutes: value,
        fact: {
          domain: "games" as const,
          name: game.name,
          imageUrl: game.headerImage,
          value,
          unit: "minutes" as const,
        },
      },
    ];
  });
};

const music: Loader = async (prisma, userIds, since) => {
  const rows = await prisma.listen.groupBy({
    by: ["userId", "trackId"],
    where: { userId: { in: userIds }, listenedAt: { gte: since } },
    _count: { trackId: true },
    orderBy: { _count: { trackId: "desc" } },
    take: STATS_QUERY_LIMIT,
  });
  const artistOfTrack = new Map<string, { id: string; name: string; imageUrl: string | null }>();
  for (const ids of chunked([...new Set(rows.map((row) => row.trackId))], QUERY_CHUNK)) {
    const tracks = await prisma.track.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        artist: { select: { id: true, name: true, displayName: true, imageUrl: true } },
      },
    });
    for (const { id, artist } of tracks) {
      artistOfTrack.set(id, {
        id: artist.id,
        name: artist.displayName ?? artist.name,
        imageUrl: artist.imageUrl,
      });
    }
  }
  const totals = new Map<string, number>();
  const byArtist = new Map<string, number>();
  const artists = new Map([...artistOfTrack.values()].map((artist) => [artist.id, artist]));
  for (const row of rows) {
    addTo(totals, row.userId, row._count.trackId);
    const artist = artistOfTrack.get(row.trackId);
    if (artist) addTo(byArtist, keyOf(row.userId, artist.id), row._count.trackId);
  }
  const top = new Map<string, { artistId: string; plays: number }>();
  for (const [key, plays] of byArtist) {
    const [userId, artistId] = splitKey(key);
    if (plays > (top.get(userId)?.plays ?? 0)) top.set(userId, { artistId, plays });
  }
  return [...top].map(([userId, { artistId }]) => {
    const { name, imageUrl } = artists.get(artistId)!;
    const value = totals.get(userId)!;
    return {
      userId,
      minutes: value * MUSIC_MINUTES_PER_PLAY,
      fact: { domain: "music" as const, name, imageUrl, value, unit: "plays" as const },
    };
  });
};

const watch: Loader = async (prisma, userIds, since) => {
  const rows = await prisma.watchEvent.groupBy({
    by: ["userId", "titleId"],
    where: {
      userId: { in: userIds },
      watchedAt: { gte: since },
      precision: { not: "unknown" },
    },
    _count: { titleId: true },
    orderBy: { _count: { titleId: "desc" } },
    take: STATS_QUERY_LIMIT,
  });
  const info = new Map<
    string,
    { type: string; name: string; imageUrl: string | null; runtime: number | null }
  >();
  for (const ids of chunked([...new Set(rows.map((row) => row.titleId))], QUERY_CHUNK)) {
    const titles = await prisma.title.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        type: true,
        name: true,
        displayName: true,
        posterUrl: true,
        runtimeMinutes: true,
      },
    });
    for (const title of titles) {
      info.set(title.id, {
        type: title.type,
        name: title.displayName ?? title.name,
        imageUrl: title.posterUrl,
        runtime: title.runtimeMinutes,
      });
    }
  }
  return rows.flatMap((row) => {
    const title = info.get(row.titleId);
    if (!title) return [];
    const count = row._count.titleId;
    const isShow = title.type === "show";
    const each = title.runtime ?? (isShow ? DEFAULT_EPISODE_MINUTES : DEFAULT_MOVIE_MINUTES);
    return [
      {
        userId: row.userId,
        minutes: count * each,
        fact: {
          domain: "watch" as const,
          name: title.name,
          imageUrl: title.imageUrl,
          value: isShow ? count : count * each,
          unit: isShow ? ("episodes" as const) : ("minutes" as const),
        },
      },
    ];
  });
};

const read: Loader = async (prisma, userIds, since) => {
  const rows = await prisma.readEvent.groupBy({
    by: ["userId", "readTitleId"],
    where: {
      userId: { in: userIds },
      readAt: { gte: since },
      precision: { not: "unknown" },
      chaptersRead: { gt: 0 },
    },
    _sum: { chaptersRead: true },
  });
  const info = new Map<string, { name: string; imageUrl: string | null }>();
  for (const ids of chunked([...new Set(rows.map((row) => row.readTitleId))], QUERY_CHUNK)) {
    const titles = await prisma.readTitle.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true, displayName: true, coverUrl: true },
    });
    for (const title of titles) {
      info.set(title.id, { name: title.displayName ?? title.name, imageUrl: title.coverUrl });
    }
  }
  return rows.flatMap((row) => {
    const title = info.get(row.readTitleId);
    const value = row._sum.chaptersRead ?? 0;
    if (!title) return [];
    return [
      {
        userId: row.userId,
        minutes: value * READ_MINUTES_PER_CHAPTER,
        fact: { domain: "read" as const, ...title, value, unit: "chapters" as const },
      },
    ];
  });
};

export const AWAY_LOADERS: Record<SocialDomain, Loader> = { games, music, watch, read };
