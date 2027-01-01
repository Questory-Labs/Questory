import { describe, expect, it, vi } from "vitest";
import type { SocialItem } from "@questorylabs/shared";
import { CompareService, comparePeriod } from "../../src/social/compare.service";
import { RecommendationService } from "../../src/social/recommendation.service";
import { SocialProfileService } from "../../src/social/social-profile.service";
import { buildProfileDays } from "../../src/social/social-stats.service";
import type { UserStats } from "../../src/social/stats/stats.types";
import { normalizeRating } from "../../src/social/stats/stats.util";
import { CacheService } from "../../src/cache/cache.service";
import { privacyFor } from "../support/privacy";

const item = (ref: string, value: number, extra: Partial<SocialItem> = {}): SocialItem => ({
  ref,
  name: ref,
  imageUrl: null,
  value,
  unit: "minutes",
  rating: null,
  ...extra,
});

const stats = (overrides: Partial<UserStats> = {}): UserStats => {
  const empty = (unit: "minutes" | "plays" | "chapters") => ({
    unit,
    year: { total: 0, items: [] },
    all: { total: 0, items: [] },
    days: [],
  });
  return {
    games: empty("minutes"),
    music: empty("plays"),
    watch: empty("minutes"),
    read: empty("chapters"),
    ...overrides,
  };
};

const games = (items: SocialItem[], days: [string, number][] = []) => {
  const total = items.reduce((sum, row) => sum + row.value, 0);
  return { unit: "minutes" as const, year: { total, items }, all: { total, items }, days };
};

const BEA = stats({
  games: games([item("hades", 900), item("factorio", 600)], [["2026-12-01", 90]]),
  music: {
    unit: "plays",
    year: { total: 0, items: [] },
    all: { total: 50, items: [item("mitski", 50, { unit: "plays" })] },
    days: [["2026-12-01", 300]],
  },
});
const ADA = stats({ games: games([item("hades", 400), item("celeste", 700)]) });

const WISHLIST = [
  {
    store: "steam",
    externalId: "1",
    appId: 1,
    gameId: "silksong",
    name: "Silksong",
    headerImage: null,
    discountPercent: 20,
    currentPrice: 1999,
    targetPrice: 999,
    game: null,
  },
];

const setup = (privacy: Parameters<typeof privacyFor>[0] = {}, friends = true) => {
  const access = privacyFor(privacy);
  const owner = { id: "bea", personaName: "Bea", avatarUrl: null, createdAt: new Date(0) };
  const prisma = {
    user: { findUniqueOrThrow: async () => owner, findUnique: async () => owner },
    wishlistItem: { findMany: async () => WISHLIST },
    game: { findMany: async () => [] },
    libraryEntry: { findMany: async () => [] },
    artist: { findMany: async () => [] },
  } as any;
  const friendships = {
    requireFriend: async () => {
      if (!friends) throw new Error("Friend not found");
      return { since: new Date(0) };
    },
  } as any;
  const statsService = { get: async (id: string) => (id === "bea" ? BEA : ADA) } as any;
  const activity = {
    latest: async (_id: string, visible: Set<string>) =>
      visible.has("activity") ? { domain: "games" } : null,
    playingOnSteam: async () => new Map(),
  } as any;
  const codes = { findOwner: async (code: string) => (code === "good" ? owner : null) } as any;
  return {
    profiles: new SocialProfileService(prisma, access, statsService, activity, friendships, codes),
    compare: new CompareService(prisma, access, statsService, friendships),
  };
};

describe("SocialProfileService", () => {
  it("shows a friend every shared section and what you have in common", async () => {
    const profile = await setup().profiles.friend("ada", "bea");
    expect(profile.sections.map((s) => [s.domain, s.period])).toEqual([
      ["games", "year"],
      ["music", "all"],
    ]);
    expect(profile.sections[0]!.items.map((i) => [i.ref, i.shared])).toEqual([
      ["hades", true],
      ["factorio", false],
    ]);
    expect(profile.common.favorites.map((f) => f.ref)).toEqual(["hades"]);
    expect(profile.common.wishlist.map((w) => w.ref)).toEqual(["silksong"]);
    expect(profile.days).toEqual([{ date: "2026-12-01", domain: "music", level: 4 }]);
  });

  it("refuses people who are not friends", async () => {
    await expect(setup({}, false).profiles.friend("ada", "bea")).rejects.toThrow("Friend not found");
  });

  it("leaves no trace of a private section", async () => {
    const { profiles } = setup({
      bea: { audiences: { music: "private", wishlist: "private", activity: "private" } },
    });
    const profile = await profiles.friend("ada", "bea");
    expect(JSON.stringify(profile)).not.toMatch(/mitski|music|silksong/i);
    expect(profile.days).toEqual([{ date: "2026-12-01", domain: "games", level: 2 }]);
    expect(profile.wishlist).toBeNull();
    expect(profile.activity).toBeNull();
  });

  it("gives the link only what is open to everyone", async () => {
    const closed = await setup().profiles.byCode("good");
    expect(closed).toMatchObject({ sections: [], days: [], wishlist: null, activity: null });
    const open = await setup({ bea: { audiences: { games: "link" } } }).profiles.byCode("good");
    expect(open.sections.map((s) => s.domain)).toEqual(["games"]);
    expect(open).not.toHaveProperty("userId");
  });

  it("treats a switched-off link like a wrong code", async () => {
    const { profiles } = setup({ bea: { profileLinkEnabled: false } });
    await expect(profiles.byCode("good")).rejects.toThrow("Profile not found");
    await expect(setup().profiles.byCode("bad")).rejects.toThrow("Profile not found");
  });

  it("never returns prices", async () => {
    const { profiles } = setup({ bea: { audiences: { wishlist: "link", games: "link" } } });
    for (const result of [await profiles.friend("ada", "bea"), await profiles.byCode("good")]) {
      expect(JSON.stringify(result)).not.toMatch(/price|1999|999\b/i);
    }
  });
});

describe("CompareService", () => {
  it("compares shared titles and lists what the other has not tried", async () => {
    const result = await setup().compare.compare("ada", "bea");
    expect(result.domains.map((d) => d.domain)).toEqual(["games", "music"]);
    expect(result.domains[0]!.all).toMatchObject({
      total: { you: 1100, friend: 1500 },
      items: [{ ref: "hades", you: 400, friend: 900 }],
    });
    expect(result.youLove.map((i) => i.ref)).toEqual(["hades", "celeste"]);
  });

  it("skips private sections on both sides of the lists", async () => {
    const result = await setup({ bea: { audiences: { games: "private" } } }).compare.compare(
      "ada",
      "bea",
    );
    expect(JSON.stringify(result)).not.toMatch(/hades|celeste|factorio/);
  });

  it("does not compare episodes with minutes", () => {
    const you = { total: 1, items: [item("show", 50)] };
    const friend = { total: 1, items: [item("show", 3, { unit: "episodes" })] };
    expect(comparePeriod(you, friend).items).toEqual([]);
  });
});

describe("RecommendationService", () => {
  const send = (tried: string[], isFriend = true) => {
    const upsert = vi.fn();
    const create = vi.fn();
    const service = new RecommendationService(
      {
        game: { findUnique: async () => ({ name: "Hades", headerImage: null }) },
        libraryEntry: { findMany: async () => tried.map((gameId) => ({ gameId })) },
        user: { findUniqueOrThrow: async () => ({ personaName: "Ada" }) },
        friendRecommendation: { upsert },
      } as any,
      new CacheService(),
      privacyFor(),
      {
        requireFriend: async () => {
          if (!isFriend) throw new Error("Friend not found");
        },
      } as any,
      { create } as any,
    );
    const run = () =>
      service.send("ada", { friendId: "bea", domain: "games", ref: "hades", note: "" });
    return { run, upsert, create };
  };

  it("sends something you have played, notifying once a day", async () => {
    const { run, upsert, create } = send(["hades"]);
    await run();
    await run();
    expect(upsert).toHaveBeenCalledTimes(2);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("refuses strangers and things you never tried", async () => {
    await expect(send(["hades"], false).run()).rejects.toThrow("Friend not found");
    await expect(send([]).run()).rejects.toThrow(/your own history/);
  });
});

describe("received recommendations", () => {
  it("asks for every accepted friend, without a friend cap", async () => {
    const findMany = vi.fn(async (_args: any) => []);
    const service = new RecommendationService(
      { friendRecommendation: { findMany } } as any,
      new CacheService(),
      privacyFor(),
      {} as any,
      {} as any,
    );
    await service.received("ada");
    expect(findMany.mock.calls[0]![0].where).toMatchObject({
      toUserId: "ada",
      dismissedAt: null,
      from: {
        OR: [
          { requestedFriendships: { some: { addresseeId: "ada", status: "accepted" } } },
          { addressedFriendships: { some: { requesterId: "ada", status: "accepted" } } },
        ],
      },
    });
  });
});

describe("stats helpers", () => {
  it("puts half-star ratings on the ten-point scale", () => {
    expect(normalizeRating(4.5, "letterboxd_csv")).toBe(9);
    expect(normalizeRating(4, "manual")).toBe(8);
    expect(normalizeRating(8, "trakt")).toBe(8);
    expect(normalizeRating(0, "trakt")).toBeNull();
  });

  it("colours a day by its biggest visible section", () => {
    const both = new Set(["games", "music"]);
    expect(buildProfileDays(BEA, both)[0]).toMatchObject({ domain: "music", level: 4 });
    expect(buildProfileDays(BEA, new Set(["games"]))[0]).toMatchObject({ domain: "games", level: 2 });
    expect(buildProfileDays(BEA, new Set())).toEqual([]);
  });
});
