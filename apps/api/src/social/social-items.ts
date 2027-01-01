import type { SocialDomain, SocialItem } from "@questorylabs/shared";
import type { PrismaService } from "../prisma/prisma.service";

const LOVED_GAME_MINUTES = 300;
const LOVED_PLAYS = 20;
const LOVED_RATING = 8;
const LOVED_EPISODES = 6;
const LOVED_CHAPTERS = 20;

export const isLoved = (domain: SocialDomain, item: SocialItem): boolean => {
  if (domain === "games") return item.value >= LOVED_GAME_MINUTES;
  if (domain === "music") return item.value >= LOVED_PLAYS;
  if (item.rating != null) return item.rating >= LOVED_RATING;
  if (domain === "watch") return item.unit === "episodes" && item.value >= LOVED_EPISODES;
  return item.value >= LOVED_CHAPTERS;
};

export const triedRefs = async (
  prisma: PrismaService,
  userId: string,
  domain: SocialDomain,
  refs: string[],
  opts: { includeHidden: boolean },
): Promise<Set<string>> => {
  if (!refs.length) return new Set();
  switch (domain) {
    case "games": {
      const rows = await prisma.libraryEntry.findMany({
        where: {
          userId,
          gameId: { in: refs },
          playtimeForever: { gt: 0 },
          ...(opts.includeHidden ? {} : { hidden: false }),
        },
        select: { gameId: true },
      });
      return new Set(rows.map((row) => row.gameId));
    }
    case "music": {
      const rows = await prisma.artist.findMany({
        where: { id: { in: refs }, tracks: { some: { listens: { some: { userId } } } } },
        select: { id: true },
      });
      return new Set(rows.map((row) => row.id));
    }
    case "watch": {
      const rows = await prisma.title.findMany({
        where: { id: { in: refs }, watchEvents: { some: { userId } } },
        select: { id: true },
      });
      return new Set(rows.map((row) => row.id));
    }
    case "read": {
      const rows = await prisma.readTitle.findMany({
        where: {
          id: { in: refs },
          OR: [
            { listStates: { some: { userId, listStatus: { not: "planning" } } } },
            { readEvents: { some: { userId } } },
          ],
        },
        select: { id: true },
      });
      return new Set(rows.map((row) => row.id));
    }
  }
};

export const findSocialItem = async (
  prisma: PrismaService,
  domain: SocialDomain,
  id: string,
): Promise<{ name: string; imageUrl: string | null } | null> => {
  switch (domain) {
    case "games": {
      const row = await prisma.game.findUnique({
        where: { id },
        select: { name: true, headerImage: true },
      });
      return row && { name: row.name, imageUrl: row.headerImage };
    }
    case "music": {
      const row = await prisma.artist.findUnique({
        where: { id },
        select: { name: true, displayName: true, imageUrl: true },
      });
      return row && { name: row.displayName ?? row.name, imageUrl: row.imageUrl };
    }
    case "watch": {
      const row = await prisma.title.findUnique({
        where: { id },
        select: { name: true, displayName: true, posterUrl: true },
      });
      return row && { name: row.displayName ?? row.name, imageUrl: row.posterUrl };
    }
    case "read": {
      const row = await prisma.readTitle.findUnique({
        where: { id },
        select: { name: true, displayName: true, coverUrl: true },
      });
      return row && { name: row.displayName ?? row.name, imageUrl: row.coverUrl };
    }
  }
};
