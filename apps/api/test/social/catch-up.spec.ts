import { describe, expect, it, vi } from "vitest";
import { awayWindow, CatchUpService } from "../../src/social/catch-up.service";
import { AWAY_LOADERS } from "../../src/social/catch-up-away";
import { rankBehind, showsBehind } from "../../src/social/catch-up-behind";
import { privacyFor } from "../support/privacy";

const NOW = new Date("2027-01-01T12:00:00Z");
const hoursAgo = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000);
const person = (id: string) => ({ userId: id, name: id, avatarUrl: null });

describe("awayWindow", () => {
  it("starts a week back on the first visit", () => {
    expect(awayWindow(null, NOW)).toEqual({ since: hoursAgo(7 * 24), rolled: true });
  });

  it("keeps the window during a visit and moves it on the next one", () => {
    const state = { since: hoursAgo(48), seenAt: hoursAgo(2) };
    expect(awayWindow(state, NOW)).toEqual({ since: state.since, rolled: false });
    const later = { since: hoursAgo(48), seenAt: hoursAgo(20) };
    expect(awayWindow(later, NOW)).toEqual({ since: later.seenAt, rolled: true });
  });

  it("never looks back more than a month", () => {
    const state = { since: hoursAgo(5000), seenAt: hoursAgo(4000) };
    expect(awayWindow(state, NOW).since).toEqual(hoursAgo(30 * 24));
  });
});

describe("rankBehind", () => {
  const item = (ref: string, you: number, total: number, ahead: [string, number][]) => ({
    domain: "watch" as const,
    ref,
    name: ref,
    imageUrl: null,
    unit: "episodes" as const,
    you,
    total,
    minutesBehind: 0,
    ahead: ahead.map(([userId, value]) => ({ userId, value })),
  });
  const users = new Map(["bea", "cy"].map((id) => [id, person(id)]));

  it("keeps friends who are ahead, nearest first, closest title first", () => {
    const ranked = rankBehind(
      [
        item("far", 1, 100, [["bea", 90]]),
        item("close", 14, 19, [["cy", 19], ["bea", 17]]),
        item("level", 5, 10, [["bea", 5], ["cy", 2]]),
      ],
      users,
    );
    expect(ranked.map((row) => row.ref)).toEqual(["close", "far"]);
    expect(ranked[0]!.friends.map((f) => [f.user.userId, f.value])).toEqual([
      ["bea", 17],
      ["cy", 19],
    ]);
  });

  it("drops people it was not told about", () => {
    expect(rankBehind([item("x", 1, 9, [["stranger", 5]])], users)).toEqual([]);
  });
});

describe("showsBehind", () => {
  it("measures how far along someone is, not how many episodes they logged", async () => {
    const episodes = [1, 2, 3, 4, 5].map((n) => ({
      id: `e${n}`,
      seasonNumber: 1,
      episodeNumber: n,
      runtimeMinutes: 50,
    }));
    const prisma = {
      titleListState: { findMany: async () => [] },
      title: {
        findMany: async () => [
          {
            id: "t1",
            name: "Severance",
            displayName: null,
            posterUrl: null,
            runtimeMinutes: null,
            totalEpisodes: 9,
            episodes,
          },
        ],
      },
      watchEvent: {
        groupBy: async () => [{ titleId: "t1" }],
        findMany: async () => [
          { userId: "ada", episodeId: "e2" },
          { userId: "bea", episodeId: "e5" },
          { userId: "cy", episodeId: "e1" },
        ],
      },
    } as any;
    const [row] = await showsBehind(prisma, "ada", ["bea", "cy"], []);
    expect(row).toMatchObject({ you: 2, total: 9, minutesBehind: 150 });
    expect(row!.ahead).toContainEqual({ userId: "bea", value: 5 });
  });
});

describe("games while away", () => {
  const load = (baseline: number | null) => {
    const prisma = {
      playSession: { findMany: async () => [] },
      libraryEntry: { findMany: async () => [] },
      playActivitySnapshot: {
        groupBy: async ({ where }: any) => {
          const row = (min: number, max: number) => ({
            userId: "bea",
            gameId: "g1",
            _min: { playtimeForever: min },
            _max: { playtimeForever: max },
          });
          if (where.observedAt.gte) return [row(280, 300)];
          return baseline == null ? [] : [row(0, baseline)];
        },
      },
      game: { findMany: async () => [{ id: "g1", name: "Hades", headerImage: null }] },
    } as any;
    return AWAY_LOADERS.games(prisma, ["bea"], hoursAgo(24));
  };

  it("counts playtime since the last snapshot before the window", async () => {
    expect((await load(100))[0]).toMatchObject({ userId: "bea", minutes: 200 });
  });

  it("falls back to the first snapshot in the window", async () => {
    expect((await load(null))[0]).toMatchObject({ minutes: 20 });
  });
});

describe("CatchUpService", () => {
  const setup = (privacy: Parameters<typeof privacyFor>[0] = {}) => {
    const game = { id: "g1", name: "Hades", headerImage: null };
    const libraryFindMany = vi.fn(async ({ where }: any) => {
      if (where.hidden === true) return [];
      if (where.userId === "ada") {
        return [{ gameId: "g1", achievementUnlocked: 32, achievementTotal: 49, game }];
      }
      return where.userId.in.map((userId: string) => ({
        userId,
        gameId: "g1",
        achievementUnlocked: 41,
      }));
    });
    const sessions = vi.fn(async ({ where }: any) =>
      where.userId.in.map((userId: string) => ({ userId, gameId: "g1", durationSecs: 7200 })),
    );
    const empty = async () => [];
    const upsert = vi.fn();
    const prisma = {
      catchUpState: { findUnique: async () => null, upsert },
      catchUpHidden: { findMany: empty },
      user: {
        findMany: async ({ where }: any) =>
          where.id.in.map((id: string) => ({ id, personaName: id, avatarUrl: null })),
      },
      libraryEntry: { findMany: libraryFindMany },
      game: { findMany: async () => [game] },
      playSession: { findMany: sessions },
      playActivitySnapshot: { groupBy: empty },
      listen: { groupBy: empty },
      watchEvent: { groupBy: empty },
      titleListState: { findMany: empty },
      readListState: { findMany: empty },
      readEvent: { groupBy: empty },
    } as any;
    const service = new CatchUpService(
      prisma,
      privacyFor(privacy),
      { acceptedIds: async () => ["bea", "cy"] } as any,
      { received: async () => [] } as any,
    );
    return { service, upsert, sessions };
  };

  it("shows who is ahead and what friends did", async () => {
    const result = await setup().service.get("ada", NOW);
    expect(result.behind[0]).toMatchObject({ ref: "g1", unit: "achievements", you: 32, total: 49 });
    expect(result.away.map((row) => row.user.userId)).toEqual(["bea", "cy"]);
    expect(result.away[0]!.facts).toEqual([
      { domain: "games", name: "Hades", imageUrl: null, value: 120, unit: "minutes" },
    ]);
  });

  it("leaves out friends who keep games or activity to themselves", async () => {
    const games = await setup({ bea: { audiences: { games: "private" } } }).service.get("ada", NOW);
    expect(games.behind[0]!.friends.map((f) => f.user.userId)).toEqual(["cy"]);
    expect(games.away.map((row) => row.user.userId)).toEqual(["cy"]);
    const activity = await setup({ bea: { audiences: { activity: "private" } } }).service.get(
      "ada",
      NOW,
    );
    expect(activity.behind[0]!.friends).toHaveLength(2);
    expect(activity.away.map((row) => row.user.userId)).toEqual(["cy"]);
  });

  it("stores the window when it is opened", async () => {
    const { service, upsert } = setup();
    await service.seen("ada", NOW);
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ create: { userId: "ada", since: hoursAgo(168), seenAt: NOW } }),
    );
  });
});
