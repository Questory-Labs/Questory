import type { SocialItem } from "@questorylabs/shared";
import {
  DEFAULT_EPISODE_MINUTES,
  DEFAULT_MOVIE_MINUTES,
  QUERY_CHUNK,
  STATS_QUERY_LIMIT,
} from "../social.constants";
import { chunked } from "../social.util";
import type { StatsCollector } from "./stats.types";
import { addTo, dayKey, normalizeRating, rankItems } from "./stats.util";

const RATING_WEIGHT_MINUTES = 30;

type TitleInfo = {
  type: string;
  name: string;
  imageUrl: string | null;
  runtimeMinutes: number | null;
};

export const collectWatchStats: StatsCollector = async (prisma, userId, since) => {
  const [events, ratingRows] = await Promise.all([
    prisma.watchEvent.findMany({
      where: { userId },
      select: {
        titleId: true,
        episodeId: true,
        watchedAt: true,
        precision: true,
        source: true,
        rating: true,
        runtimeMinutes: true,
        episode: { select: { runtimeMinutes: true } },
      },
      orderBy: { watchedAt: "desc" },
      take: STATS_QUERY_LIMIT,
    }),
    prisma.titleListState.findMany({
      where: { userId, listType: "rating", rating: { not: null } },
      select: { titleId: true, rating: true, source: true },
      take: STATS_QUERY_LIMIT,
    }),
  ]);
  const ratings = new Map<string, number>();
  for (const row of [...ratingRows, ...events]) {
    if (ratings.has(row.titleId)) continue;
    const rating = normalizeRating(row.rating, row.source);
    if (rating != null) ratings.set(row.titleId, rating);
  }
  const titles = new Map<string, TitleInfo>();
  for (const ids of chunked([...new Set(events.map((e) => e.titleId))], QUERY_CHUNK)) {
    const rows = await prisma.title.findMany({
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
    for (const row of rows) {
      titles.set(row.id, {
        type: row.type,
        name: row.displayName ?? row.name,
        imageUrl: row.posterUrl,
        runtimeMinutes: row.runtimeMinutes,
      });
    }
  }
  const minutesOf = (event: (typeof events)[number]): number => {
    const title = titles.get(event.titleId);
    const fallback = title?.type === "movie" ? DEFAULT_MOVIE_MINUTES : DEFAULT_EPISODE_MINUTES;
    return (
      event.runtimeMinutes ?? event.episode?.runtimeMinutes ?? title?.runtimeMinutes ?? fallback
    );
  };
  const summarize = (rows: typeof events) => {
    const minutes = new Map<string, number>();
    const episodes = new Map<string, Set<string>>();
    let total = 0;
    for (const event of rows) {
      const value = minutesOf(event);
      total += value;
      addTo(minutes, event.titleId, value);
      const seen = episodes.get(event.titleId) ?? new Set<string>();
      if (event.episodeId) seen.add(event.episodeId);
      episodes.set(event.titleId, seen);
    }
    const items = [...minutes].flatMap(([ref, spent]): SocialItem[] => {
      const title = titles.get(ref);
      if (!title) return [];
      const count = episodes.get(ref)?.size ?? 0;
      return [
        {
          ref,
          name: title.name,
          imageUrl: title.imageUrl,
          value: count > 0 ? count : spent,
          unit: count > 0 ? "episodes" : "minutes",
          rating: ratings.get(ref) ?? null,
        },
      ];
    });
    return {
      total,
      items: rankItems(
        items,
        (item) => minutes.get(item.ref)! + (item.rating ?? 0) * RATING_WEIGHT_MINUTES,
      ),
    };
  };
  const dated = events.filter((e) => e.precision !== "unknown" && e.watchedAt >= since);
  const days = new Map<string, number>();
  for (const event of dated) addTo(days, dayKey(event.watchedAt), minutesOf(event));
  return { unit: "minutes", year: summarize(dated), all: summarize(events), days: [...days] };
};
