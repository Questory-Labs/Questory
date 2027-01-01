import {
  mergeItemMinutes,
  minutesByItem,
  normalizeSessions,
  sessionMinuteEvents,
  snapshotMinuteEvents,
} from "../../games/rewind/games-rewind-stats";
import { QUERY_CHUNK, STATS_ITEM_LIMIT, STATS_QUERY_LIMIT } from "../social.constants";
import { chunked } from "../social.util";
import type { StatsCollector } from "./stats.types";
import { addTo, rankItems } from "./stats.util";

const TIME_ZONE = "UTC";

export const collectGamesStats: StatsCollector = async (prisma, userId, since) => {
  const played = { userId, hidden: false, playtimeForever: { gt: 0 } };
  const [entries, lifetime, hiddenRows, sessionRows, snapshotRows, baselineRows] =
    await Promise.all([
      prisma.libraryEntry.findMany({
        where: played,
        select: {
          gameId: true,
          playtimeForever: true,
          game: { select: { name: true, headerImage: true } },
        },
        orderBy: { playtimeForever: "desc" },
        take: STATS_ITEM_LIMIT,
      }),
      prisma.libraryEntry.aggregate({ where: played, _sum: { playtimeForever: true } }),
      prisma.libraryEntry.findMany({ where: { userId, hidden: true }, select: { gameId: true } }),
      prisma.playSession.findMany({
        where: { userId, endedAt: { gte: since } },
        select: {
          gameId: true,
          title: true,
          startedAt: true,
          durationSecs: true,
          game: { select: { name: true, headerImage: true, genres: true } },
        },
        orderBy: { endedAt: "desc" },
        take: STATS_QUERY_LIMIT,
      }),
      prisma.playActivitySnapshot.findMany({
        where: { userId, observedAt: { gte: since } },
        select: { gameId: true, observedAt: true, playtimeForever: true },
        orderBy: { observedAt: "desc" },
        take: STATS_QUERY_LIMIT,
      }),
      prisma.playActivitySnapshot.groupBy({
        by: ["gameId"],
        where: { userId, observedAt: { lt: since } },
        _max: { playtimeForever: true },
      }),
    ]);
  const hidden = new Set(hiddenRows.map((row) => row.gameId));
  const sessionEvents = sessionMinuteEvents(
    normalizeSessions(sessionRows.filter((row) => !row.gameId || !hidden.has(row.gameId))),
    TIME_ZONE,
  );
  const snapshotEvents = snapshotMinuteEvents(
    snapshotRows.filter((row) => !hidden.has(row.gameId)),
    new Map(baselineRows.map((row) => [row.gameId, row._max.playtimeForever ?? 0])),
    new Map(),
    TIME_ZONE,
  );
  const sessionMinutes = minutesByItem(sessionEvents);
  const snapshotMinutes = minutesByItem(snapshotEvents);
  const yearMinutes = mergeItemMinutes(sessionMinutes, snapshotMinutes);
  const info = new Map(entries.map((row) => [row.gameId, row.game]));
  for (const row of sessionRows) if (row.gameId && row.game) info.set(row.gameId, row.game);
  const missing = [...yearMinutes.keys()].filter((id) => !id.startsWith("title:") && !info.has(id));
  for (const ids of chunked(missing, QUERY_CHUNK)) {
    const games = await prisma.game.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true, headerImage: true },
    });
    for (const game of games) info.set(game.id, game);
  }
  const toItem = (ref: string, value: number) => ({
    ref,
    name: info.get(ref)!.name,
    imageUrl: info.get(ref)!.headerImage,
    value,
    unit: "minutes" as const,
    rating: null,
  });
  const sum = (minutes: Map<string, number>) => [...minutes.values()].reduce((a, b) => a + b, 0);
  const days = new Map<string, number>();
  const dayEvents = sum(sessionMinutes) >= sum(snapshotMinutes) ? sessionEvents : snapshotEvents;
  for (const event of dayEvents) addTo(days, event.day, event.minutes);
  return {
    unit: "minutes",
    year: {
      total: sum(yearMinutes),
      items: rankItems(
        [...yearMinutes].filter(([id]) => info.has(id)).map(([id, value]) => toItem(id, value)),
      ),
    },
    all: {
      total: lifetime._sum.playtimeForever ?? 0,
      items: rankItems(entries.map((row) => toItem(row.gameId, row.playtimeForever))),
    },
    days: [...days],
  };
};
