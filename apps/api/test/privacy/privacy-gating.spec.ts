import { describe, expect, it } from "vitest";
import { parseSearchQuery } from "@questorylabs/shared";
import type { RewindAllStats, RewindGamesStats, RewindMusicStats } from "@questorylabs/shared";
import { CacheService } from "../../src/cache/cache.service";
import { FriendsService } from "../../src/friends/friends.service";
import { RewindShareService, withoutPrivateSections } from "../../src/rewind/rewind-share.service";
import { searchFriends } from "../../src/search/search-friends";
import { OPEN_AUDIENCES, privacyFor } from "../support/privacy";

const TOKEN = "a".repeat(32);

const gamesStats = {
  domain: "games",
  monthly: [{ month: "2026-12-01", count: 60 }],
} as unknown as RewindGamesStats;
const musicStats = {
  domain: "music",
  monthly: [{ month: "2026-12-02", count: 9 }],
} as unknown as RewindMusicStats;
const ai = { content: "You played a lot and listened more.", generatedAt: "2026-12-31" };
const all: RewindAllStats = {
  domain: "all",
  period: "2026-12",
  domains: { games: gamesStats, music: musicStats },
  daily: [
    { date: "2026-12-01", counts: { games: 60 } },
    { date: "2026-12-02", counts: { music: 9 } },
  ],
  busiestSince: "2026-03",
};

describe("rewind links", () => {
  it("stay as published while nothing is private", () => {
    const snapshot = { stats: all, ai };
    expect(withoutPrivateSections(snapshot, OPEN_AUDIENCES)).toBe(snapshot);
  });

  it("drop a private section everywhere, including the written summary", () => {
    const result = withoutPrivateSections({ stats: all, ai }, { ...OPEN_AUDIENCES, music: "private" });
    expect(result!.ai).toBeNull();
    expect(result!.stats).toMatchObject({
      domains: { games: gamesStats },
      daily: [{ date: "2026-12-01", counts: { games: 60 } }],
      busiestSince: null,
    });
    expect(JSON.stringify(result)).not.toContain("music");
  });

  it("stop working when their section is private", () => {
    const closed = { ...OPEN_AUDIENCES, games: "private", music: "private" } as const;
    expect(withoutPrivateSections({ stats: gamesStats, ai: null }, closed)).toBeNull();
    expect(withoutPrivateSections({ stats: all, ai }, closed)).toBeNull();
  });

  it.each(["games", "activity"] as const)("turn the badge off when %s is private", async (section) => {
    const service = new RewindShareService(
      {
        rewindShare: {
          findUnique: async () => ({
            id: "s1",
            kind: "badge",
            userId: "ada",
            revokedAt: null,
            user: { personaName: "Ada", avatarUrl: null },
          }),
        },
      } as any,
      {} as any,
      new CacheService(),
      privacyFor({ ada: { audiences: { [section]: "private" } } }),
    );
    await expect(service.resolveBadge(TOKEN)).rejects.toThrow("Share not found");
  });
});

const STEAM_ROW = {
  friendSteamId: "70000",
  friendUserId: "bea",
  personaName: "Bea",
  avatarUrl: null,
};

describe("Steam friends", () => {
  it("search does not say someone is on Questory when they cannot be found", async () => {
    const prisma = { friendship: { findMany: async () => [STEAM_ROW] } } as any;
    const query = parseSearchQuery("");
    const open = await searchFriends(prisma, privacyFor(), "ada", query, 5);
    expect(open[0]!.friendUserId).toBe("bea");
    const hidden = privacyFor({ bea: { steamDiscoverable: false } });
    expect((await searchFriends(prisma, hidden, "ada", query, 5))[0]!.friendUserId).toBeNull();
  });

  it("compare skips a private wishlist and a hidden account", async () => {
    const prisma = {
      friendship: { findUnique: async () => STEAM_ROW },
      libraryEntry: { findMany: async () => [] },
      friendLibraryCache: { findMany: async () => [] },
      wishlistItem: { findMany: async () => [{ appId: 1 }] },
    } as any;
    const accounts = { findUserBySteamId: async () => ({ id: "bea" }) } as any;
    const open = await new FriendsService(prisma, accounts, privacyFor()).compare("ada", "70000");
    expect(open).toMatchObject({ mutualWishlist: 1, friend: { friendUserId: "bea" } });
    const closed = await new FriendsService(
      prisma,
      accounts,
      privacyFor({ bea: { audiences: { wishlist: "private" }, steamDiscoverable: false } }),
    ).compare("ada", "70000");
    expect(closed).toMatchObject({ mutualWishlist: 0, friend: { friendUserId: null } });
    const hidden = await new FriendsService(
      prisma,
      accounts,
      privacyFor({ bea: { steamDiscoverable: false } }),
    ).compare("ada", "70000");
    expect(hidden).toMatchObject({ mutualWishlist: 0, friend: { friendUserId: null } });
  });
});
