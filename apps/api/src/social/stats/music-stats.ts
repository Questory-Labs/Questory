import type { SocialItem } from "@questorylabs/shared";
import { MUSIC_MINUTES_PER_PLAY, QUERY_CHUNK, STATS_QUERY_LIMIT } from "../social.constants";
import { chunked } from "../social.util";
import type { StatsCollector } from "./stats.types";
import { addTo, dayKey, rankItems } from "./stats.util";

export const collectMusicStats: StatsCollector = async (prisma, userId, since) => {
  const plays = (from?: Date) =>
    prisma.listen.groupBy({
      by: ["trackId"],
      where: { userId, ...(from ? { listenedAt: { gte: from } } : {}) },
      _count: { trackId: true },
      orderBy: { _count: { trackId: "desc" } },
      take: STATS_QUERY_LIMIT,
    });
  const [allRows, yearRows, buckets] = await Promise.all([
    plays(),
    plays(since),
    prisma.listenHourBucket.findMany({
      where: { userId, hourStart: { gte: since } },
      select: { hourStart: true, listenCount: true },
      take: STATS_QUERY_LIMIT,
    }),
  ]);
  const artistOfTrack = new Map<string, string>();
  const artists = new Map<string, { name: string; imageUrl: string | null }>();
  for (const ids of chunked(allRows.map((row) => row.trackId), QUERY_CHUNK)) {
    const tracks = await prisma.track.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        artist: { select: { id: true, name: true, displayName: true, imageUrl: true } },
      },
    });
    for (const { id, artist } of tracks) {
      artistOfTrack.set(id, artist.id);
      artists.set(artist.id, {
        name: artist.displayName ?? artist.name,
        imageUrl: artist.imageUrl,
      });
    }
  }
  const summarize = (rows: typeof allRows) => {
    const byArtist = new Map<string, number>();
    for (const row of rows) {
      const artistId = artistOfTrack.get(row.trackId);
      if (artistId) addTo(byArtist, artistId, row._count.trackId);
    }
    const items = [...byArtist].map(
      ([ref, value]): SocialItem => ({
        ref,
        ...artists.get(ref)!,
        value,
        unit: "plays",
        rating: null,
      }),
    );
    return {
      total: rows.reduce((sum, row) => sum + row._count.trackId, 0),
      items: rankItems(items),
    };
  };
  const days = new Map<string, number>();
  for (const row of buckets) {
    addTo(days, dayKey(row.hourStart), row.listenCount * MUSIC_MINUTES_PER_PLAY);
  }
  return { unit: "plays", year: summarize(yearRows), all: summarize(allRows), days: [...days] };
};
