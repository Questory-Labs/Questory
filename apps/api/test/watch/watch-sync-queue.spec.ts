import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UnrecoverableError, Worker } from "bullmq";
import { WatchSyncQueue } from "../../src/watch/sync/watch-sync.queue";
import { InlineSyncQueue } from "../../src/watch/sync/inline-sync-queue";
import { ProviderRateLimitError } from "../../src/lib/provider-rate-limit";
import { WATCH_SYNC_BACKOFF_MS } from "../../src/watch/lib/connected-sync";

const svc = () => ({
  syncList: vi.fn().mockResolvedValue({ ok: true }),
  syncHistory: vi.fn().mockResolvedValue({ ok: true }),
  isSyncing: vi.fn().mockReturnValue(false),
});

const make = (overrides: any = {}) => {
  const prisma = {
    ...overrides,
    sourceConnection: {
      findUnique: vi.fn().mockResolvedValue({ id: "conn" }),
      ...overrides.sourceConnection,
    },
  };
  const services = {
    trakt: svc(),
    anilist: svc(),
    mal: svc(),
    kitsu: svc(),
    bangumi: svc(),
    shikimori: svc(),
  };
  const queue = new WatchSyncQueue(
    prisma,
    services.trakt as any,
    services.anilist as any,
    services.mal as any,
    services.kitsu as any,
    services.bangumi as any,
    services.shikimori as any,
  );
  return { queue, services };
};

const job = (data: any, attemptsMade = 0) =>
  ({ data, attemptsMade, updateData: vi.fn().mockResolvedValue(undefined) }) as any;

describe("WatchSyncQueue.processJob", () => {
  it("pauses the provider lane on 429 and requeues without spending an attempt", async () => {
    const { queue, services } = make();
    services.anilist.syncList.mockRejectedValueOnce(
      new ProviderRateLimitError("AniList", 45_000),
    );
    const worker = { rateLimit: vi.fn().mockResolvedValue(undefined) };
    const j = job({ userId: "u1" });

    const err = await queue.processJob("anilist", j, worker as any).catch((e) => e);

    expect(worker.rateLimit).toHaveBeenCalledWith(45_000);
    expect(j.updateData).toHaveBeenCalledWith({ userId: "u1", rateLimitHits: 1 });
    expect(err).toBeInstanceOf(Worker.RateLimitError().constructor);
  });

  it("rethrows ordinary errors for BullMQ backoff and marks the last attempt unrecoverable", async () => {
    const { queue, services } = make();
    const worker = { rateLimit: vi.fn() };
    services.mal.syncList.mockRejectedValue(new Error("MAL GET: 502"));

    const first = await queue.processJob("mal", job({ userId: "u1" }, 0), worker as any).catch((e) => e);
    expect(first.message).toBe("MAL GET: 502");
    expect(first).not.toBeInstanceOf(UnrecoverableError);

    const last = await queue.processJob("mal", job({ userId: "u1" }, 2), worker as any).catch((e) => e);
    expect(last).toBeInstanceOf(UnrecoverableError);
    expect(worker.rateLimit).not.toHaveBeenCalled();
  });

  it("skips users whose sync is already running in-process", async () => {
    const { queue, services } = make();
    services.trakt.isSyncing.mockReturnValue(true);
    await queue.processJob("trakt", job({ userId: "u1" }), { rateLimit: vi.fn() } as any);
    expect(services.trakt.syncHistory).not.toHaveBeenCalled();
  });

  it("completes without calling the provider when the user disconnected after enqueue", async () => {
    const findUnique = vi.fn().mockResolvedValue(null);
    const { queue, services } = make({ sourceConnection: { findUnique } });
    await expect(
      queue.processJob("mal", job({ userId: "u1" }), { rateLimit: vi.fn() } as any),
    ).resolves.toBeUndefined();
    expect(findUnique).toHaveBeenCalledWith({
      where: { userId_provider: { userId: "u1", provider: "mal" } },
      select: { id: true },
    });
    expect(services.mal.syncList).not.toHaveBeenCalled();
  });
});

describe("WatchSyncQueue BullMQ lane", () => {
  const fakeLane = (state: string | null) => {
    const existing = state
      ? {
          priority: 10,
          getState: vi.fn().mockResolvedValue(state),
          changePriority: vi.fn(),
          promote: vi.fn(),
        }
      : undefined;
    const bull = {
      getJob: vi.fn().mockResolvedValue(existing),
      addBulk: vi.fn().mockResolvedValue([]),
    };
    return { bull, existing };
  };

  it("promotes a user's waiting cron job when they request a manual sync", async () => {
    const findMany = vi.fn().mockResolvedValue([{ provider: "trakt" }]);
    const { queue } = make({ sourceConnection: { findMany } });
    const { bull, existing } = fakeLane("prioritized");
    (queue as any).lanes.set("trakt", { queue: bull });

    await queue.enqueueUser("u1");

    expect(bull.getJob).toHaveBeenCalledWith("trakt-u1");
    expect(existing!.changePriority).toHaveBeenCalledWith({ priority: 0 });
    expect(bull.addBulk.mock.calls[0][0][0].opts.priority).toBeUndefined();
  });

  it("promotes a delayed retry and lifts its cron priority on a manual sync", async () => {
    const findMany = vi.fn().mockResolvedValue([{ provider: "trakt" }]);
    const { queue } = make({ sourceConnection: { findMany } });
    const { bull, existing } = fakeLane("delayed");
    (queue as any).lanes.set("trakt", { queue: bull });

    await queue.enqueueUser("u1");

    expect(existing!.promote).toHaveBeenCalledTimes(1);
    expect(existing!.changePriority).toHaveBeenCalledWith({ priority: 0 });
  });

  it("leaves active jobs alone and does not look up jobs for cron batches", async () => {
    const { queue } = make({
      sourceConnection: {
        findMany: vi
          .fn()
          .mockResolvedValueOnce([{ provider: "trakt" }])
          .mockResolvedValueOnce([{ id: "c1", userId: "u2" }]),
      },
    });
    const { bull, existing } = fakeLane("active");
    (queue as any).lanes.set("trakt", { queue: bull });

    await queue.enqueueUser("u1");
    expect(existing!.changePriority).not.toHaveBeenCalled();
    expect(existing!.promote).not.toHaveBeenCalled();

    bull.getJob.mockClear();
    await queue.enqueueConnected("trakt");
    expect(bull.getJob).not.toHaveBeenCalled();
    expect(bull.addBulk.mock.calls[1][0][0].opts.priority).toBe(10);
  });
});

describe("WatchSyncQueue inline mode", () => {
  const prevRedis = process.env.REDIS_URL;
  beforeEach(() => {
    delete process.env.REDIS_URL;
  });
  afterEach(() => {
    if (prevRedis === undefined) delete process.env.REDIS_URL;
    else process.env.REDIS_URL = prevRedis;
  });

  it("enqueues every connected user for the provider, including users without Steam", async () => {
    const findMany = vi
      .fn()
      .mockResolvedValueOnce([
        { id: "c1", userId: "steam-user" },
        { id: "c2", userId: "no-steam-user" },
      ]);
    const { queue, services } = make({ sourceConnection: { findMany } });
    await queue.onModuleInit();

    await expect(queue.enqueueConnected("anilist")).resolves.toEqual({
      provider: "anilist",
      users: 2,
    });
    await vi.waitFor(() => expect(services.anilist.syncList).toHaveBeenCalledTimes(2));
    expect(services.anilist.syncList.mock.calls.map((c) => c[0])).toEqual([
      "steam-user",
      "no-steam-user",
    ]);
    await queue.onModuleDestroy();
  });

  it("enqueues only the user's connected providers for a manual sync", async () => {
    const findMany = vi.fn().mockResolvedValue([{ provider: "trakt" }, { provider: "kitsu" }]);
    const { queue, services } = make({ sourceConnection: { findMany } });
    await queue.onModuleInit();

    await expect(queue.enqueueUser("u9")).resolves.toEqual(["trakt", "kitsu"]);
    await vi.waitFor(() => {
      expect(services.trakt.syncHistory).toHaveBeenCalledWith("u9");
      expect(services.kitsu.syncList).toHaveBeenCalledWith("u9");
    });
    expect(services.anilist.syncList).not.toHaveBeenCalled();
    await queue.onModuleDestroy();
  });
});

describe("InlineSyncQueue", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("waits out a 429 before running anything else, then retries the same user", async () => {
    const calls: string[] = [];
    const run = vi.fn(async (userId: string) => {
      calls.push(userId);
      if (calls.length === 1) throw new ProviderRateLimitError("Trakt", 10_000);
    });
    const q = new InlineSyncQueue(1, run, vi.fn());
    q.add("a");
    q.add("b");

    await vi.advanceTimersByTimeAsync(0);
    expect(calls).toEqual(["a"]);
    await vi.advanceTimersByTimeAsync(9_000);
    expect(calls).toEqual(["a"]);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(calls).toEqual(["a", "a", "b"]);
    q.close();
  });

  it("dedupes queued users, backs off on errors and gives up after the last attempt", async () => {
    const run = vi.fn().mockRejectedValue(new Error("boom"));
    const onGiveUp = vi.fn();
    const q = new InlineSyncQueue(2, run, onGiveUp);
    expect(q.add("a")).toBe(true);
    expect(q.add("a")).toBe(false);

    await vi.advanceTimersByTimeAsync(0);
    expect(run).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(WATCH_SYNC_BACKOFF_MS);
    expect(run).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(WATCH_SYNC_BACKOFF_MS * 2);
    expect(run).toHaveBeenCalledTimes(3);
    expect(onGiveUp).toHaveBeenCalledWith("a", expect.any(Error));
    expect(q.add("a")).toBe(true);
    q.close();
  });

  it("runs a user waiting on a retry backoff immediately on a manual request", async () => {
    const run = vi.fn().mockRejectedValueOnce(new Error("boom")).mockResolvedValue(undefined);
    const q = new InlineSyncQueue(1, run, vi.fn());
    q.add("a");
    await vi.advanceTimersByTimeAsync(0);
    expect(run).toHaveBeenCalledTimes(1);

    expect(q.add("a", true)).toBe(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(run).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(WATCH_SYNC_BACKOFF_MS);
    expect(run).toHaveBeenCalledTimes(2);
    expect(q.add("a")).toBe(true);
    q.close();
  });

  it("moves an already-queued user to the front on a manual request", async () => {
    const calls: string[] = [];
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const run = vi.fn(async (userId: string) => {
      calls.push(userId);
      if (userId === "busy") await gate;
    });
    const q = new InlineSyncQueue(1, run, vi.fn());
    q.add("busy");
    q.add("a");
    q.add("b");
    q.add("c");

    expect(q.add("c", true)).toBe(false);
    release();
    await vi.advanceTimersByTimeAsync(0);

    expect(calls).toEqual(["busy", "c", "a", "b"]);
    q.close();
  });
});
