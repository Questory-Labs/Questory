import { Injectable } from "@nestjs/common";
import type { PrivacySection, SocialActivity, SocialDomain } from "@questorylabs/shared";
import { CacheService } from "../cache/cache.service";
import { PrismaService } from "../prisma/prisma.service";
import {
  ACTIVITY_MAX_AGE_MS,
  ACTIVITY_TTL_SECONDS,
  PLAYING_NOW_FRESH_MS,
  STEAM_PRESENCE_FRESH_MS,
} from "./social.constants";

const notHidden = (userId: string) => ({
  OR: [{ gameId: null }, { game: { libraryEntries: { none: { userId, hidden: true } } } }],
});

@Injectable()
export class ActivityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {}

  async latest(userId: string, visible: Set<PrivacySection>): Promise<SocialActivity | null> {
    if (!visible.has("activity")) return null;
    const all = await this.load(userId);
    const now = Date.now();
    return (
      all
        .filter((item) => visible.has(item.domain))
        .filter((item) => now - Date.parse(item.at) < ACTIVITY_MAX_AGE_MS)
        .sort((a, b) => Number(b.live) - Number(a.live) || b.at.localeCompare(a.at))[0] ?? null
    );
  }

  async playingOnSteam(
    viewerId: string,
    friends: { userId: string; visible: Set<PrivacySection>; discoverable: boolean }[],
  ): Promise<Map<string, SocialActivity>> {
    const ids = friends
      .filter((f) => f.discoverable && f.visible.has("activity") && f.visible.has("games"))
      .map((f) => f.userId);
    const out = new Map<string, SocialActivity>();
    if (!ids.length) return out;
    const accounts = await this.prisma.account.findMany({
      where: { provider: "steam", userId: { in: ids } },
      select: { userId: true, providerAccountId: true },
    });
    const rows = accounts.length
      ? await this.prisma.friendship.findMany({
          where: {
            userId: viewerId,
            friendSteamId: { in: accounts.map((a) => a.providerAccountId) },
            currentAppId: { not: null },
            presenceSyncedAt: { gte: new Date(Date.now() - STEAM_PRESENCE_FRESH_MS) },
          },
          select: {
            friendSteamId: true,
            currentAppId: true,
            currentGameName: true,
            presenceSyncedAt: true,
          },
        })
      : [];
    if (!rows.length) return out;
    const appIds = rows.flatMap((row) => (row.currentAppId ? [row.currentAppId] : []));
    const [games, hidden] = await Promise.all([
      this.prisma.game.findMany({
        where: { appId: { in: appIds } },
        select: { appId: true, name: true, headerImage: true },
      }),
      this.prisma.libraryEntry.findMany({
        where: { userId: { in: ids }, hidden: true, game: { appId: { in: appIds } } },
        select: { userId: true, game: { select: { appId: true } } },
      }),
    ]);
    const hiddenKeys = new Set(hidden.map((row) => `${row.userId}:${row.game.appId}`));
    for (const row of rows) {
      const owner = accounts.find((a) => a.providerAccountId === row.friendSteamId)!.userId;
      if (hiddenKeys.has(`${owner}:${row.currentAppId}`)) continue;
      const game = games.find((g) => g.appId === row.currentAppId);
      const name = game?.name ?? row.currentGameName;
      if (!name) continue;
      out.set(owner, {
        domain: "games",
        live: true,
        name,
        imageUrl: game?.headerImage ?? null,
        at: row.presenceSyncedAt!.toISOString(),
      });
    }
    return out;
  }

  private async load(userId: string): Promise<SocialActivity[]> {
    const key = `social:activity:${userId}`;
    const cached = await this.cache.getJson<SocialActivity[]>(key);
    if (cached) return cached;
    const found = await Promise.all([
      this.nowPlaying(userId),
      this.game(userId),
      this.listen(userId),
      this.watch(userId),
      this.read(userId),
    ]);
    const items = found.filter((item): item is SocialActivity => item != null);
    await this.cache.setJson(key, items, ACTIVITY_TTL_SECONDS);
    return items;
  }

  private entry(
    domain: SocialDomain,
    name: string,
    imageUrl: string | null,
    at: Date,
    live = false,
  ): SocialActivity {
    return { domain, live, name, imageUrl, at: at.toISOString() };
  }

  private async nowPlaying(userId: string): Promise<SocialActivity | null> {
    const row = await this.prisma.playingNow.findUnique({
      where: { userId },
      select: { updatedAt: true, track: { select: { artist: true } } },
    });
    if (!row || Date.now() - row.updatedAt.getTime() > PLAYING_NOW_FRESH_MS) return null;
    const { artist } = row.track;
    return this.entry("music", artist.displayName ?? artist.name, artist.imageUrl, row.updatedAt, true);
  }

  private async game(userId: string): Promise<SocialActivity | null> {
    const [session, entry] = await Promise.all([
      this.prisma.playSession.findFirst({
        where: { userId, ...notHidden(userId) },
        orderBy: { endedAt: "desc" },
        select: { title: true, endedAt: true, game: { select: { name: true, headerImage: true } } },
      }),
      this.prisma.libraryEntry.findFirst({
        where: { userId, hidden: false, lastPlayedAt: { not: null } },
        orderBy: { lastPlayedAt: "desc" },
        select: { lastPlayedAt: true, game: { select: { name: true, headerImage: true } } },
      }),
    ]);
    if (session && (!entry?.lastPlayedAt || session.endedAt >= entry.lastPlayedAt)) {
      const { game } = session;
      return this.entry("games", game?.name ?? session.title, game?.headerImage ?? null, session.endedAt);
    }
    return entry?.lastPlayedAt
      ? this.entry("games", entry.game.name, entry.game.headerImage, entry.lastPlayedAt)
      : null;
  }

  private async listen(userId: string): Promise<SocialActivity | null> {
    const row = await this.prisma.listen.findFirst({
      where: { userId },
      orderBy: { listenedAt: "desc" },
      select: { listenedAt: true, track: { select: { artist: true } } },
    });
    if (!row) return null;
    const { artist } = row.track;
    return this.entry("music", artist.displayName ?? artist.name, artist.imageUrl, row.listenedAt);
  }

  private async watch(userId: string): Promise<SocialActivity | null> {
    const row = await this.prisma.watchEvent.findFirst({
      where: { userId, precision: { not: "unknown" } },
      orderBy: { watchedAt: "desc" },
      select: {
        watchedAt: true,
        title: { select: { name: true, displayName: true, posterUrl: true } },
      },
    });
    return row
      ? this.entry("watch", row.title.displayName ?? row.title.name, row.title.posterUrl, row.watchedAt)
      : null;
  }

  private async read(userId: string): Promise<SocialActivity | null> {
    const row = await this.prisma.readEvent.findFirst({
      where: { userId, precision: { not: "unknown" } },
      orderBy: { readAt: "desc" },
      select: {
        readAt: true,
        readTitle: { select: { name: true, displayName: true, coverUrl: true } },
      },
    });
    return row
      ? this.entry("read", row.readTitle.displayName ?? row.readTitle.name, row.readTitle.coverUrl, row.readAt)
      : null;
  }
}
