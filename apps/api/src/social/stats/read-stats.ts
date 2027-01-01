import type { SocialItem } from "@questorylabs/shared";
import { QUERY_CHUNK, READ_MINUTES_PER_CHAPTER, STATS_QUERY_LIMIT } from "../social.constants";
import { chunked } from "../social.util";
import type { StatsCollector } from "./stats.types";
import { addTo, dayKey, normalizeRating, rankItems } from "./stats.util";

const RATING_WEIGHT_CHAPTERS = 10;

export const collectReadStats: StatsCollector = async (prisma, userId, since) => {
  const [states, events] = await Promise.all([
    prisma.readListState.findMany({
      where: { userId, listStatus: { not: "planning" } },
      select: { readTitleId: true, progressChapters: true, score: true, source: true },
      take: STATS_QUERY_LIMIT,
    }),
    prisma.readEvent.findMany({
      where: { userId, readAt: { gte: since }, precision: { not: "unknown" } },
      select: { readTitleId: true, readAt: true, chaptersRead: true },
      orderBy: { readAt: "desc" },
      take: STATS_QUERY_LIMIT,
    }),
  ]);
  const progress = new Map<string, number>();
  const ratings = new Map<string, number>();
  for (const row of states) {
    progress.set(
      row.readTitleId,
      Math.max(progress.get(row.readTitleId) ?? 0, row.progressChapters),
    );
    const rating = normalizeRating(row.score, row.source);
    if (rating != null) ratings.set(row.readTitleId, rating);
  }
  const year = new Map<string, number>();
  const days = new Map<string, number>();
  for (const event of events) {
    const chapters = Math.max(0, event.chaptersRead ?? 0);
    if (chapters === 0) continue;
    addTo(year, event.readTitleId, chapters);
    addTo(days, dayKey(event.readAt), chapters * READ_MINUTES_PER_CHAPTER);
  }
  const titles = new Map<string, { name: string; imageUrl: string | null }>();
  for (const ids of chunked([...new Set([...progress.keys(), ...year.keys()])], QUERY_CHUNK)) {
    const rows = await prisma.readTitle.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true, displayName: true, coverUrl: true },
    });
    for (const row of rows) {
      titles.set(row.id, { name: row.displayName ?? row.name, imageUrl: row.coverUrl });
    }
  }
  const summarize = (chapters: Map<string, number>) => ({
    total: [...chapters.values()].reduce((a, b) => a + b, 0),
    items: rankItems(
      [...chapters].flatMap(([ref, value]): SocialItem[] => {
        const title = titles.get(ref);
        return title
          ? [{ ref, ...title, value, unit: "chapters", rating: ratings.get(ref) ?? null }]
          : [];
      }),
      (item) => item.value + (item.rating ?? 0) * RATING_WEIGHT_CHAPTERS,
    ),
  });
  return { unit: "chapters", year: summarize(year), all: summarize(progress), days: [...days] };
};
