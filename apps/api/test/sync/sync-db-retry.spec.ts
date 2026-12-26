import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SyncService } from "../../src/sync/sync.service";

const lostConnection = () =>
  Object.assign(
    new Error("Client has encountered a connection error and is not queryable"),
    { clientVersion: "7.9.1" },
  );

function setup() {
  const prisma = {
    syncJob: { update: vi.fn().mockResolvedValue({}) },
    user: { update: vi.fn().mockResolvedValue({}) },
    notification: { findFirst: vi.fn().mockResolvedValue(null) },
  };
  const steam = {
    getOwnedGames: vi.fn().mockResolvedValue([]),
    getRecentlyPlayedGames: vi.fn().mockResolvedValue([]),
    getFriendList: vi.fn().mockResolvedValue([]),
    getPlayerSummaries: vi.fn().mockResolvedValue([]),
  };
  const collections = { rebuildAutoCollections: vi.fn().mockResolvedValue(undefined) };
  const notifications = { create: vi.fn().mockResolvedValue({}) };
  Object.assign(prisma, {
    familyMember: { findMany: vi.fn().mockResolvedValue([]) },
  });
  const service = new SyncService(
    prisma as never,
    {} as never,
    steam as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    collections as never,
    {} as never,
    {} as never,
    notifications as never,
  );
  const run = () =>
    (service as unknown as { process(job: unknown): Promise<void> }).process({
      data: { userId: "u1", steamId: "s1", type: "library-sync", syncJobId: "j1" },
    });
  const statuses = () =>
    prisma.syncJob.update.mock.calls.map(([arg]) => arg.data.status);
  return { prisma, collections, notifications, run, statuses };
}

describe("SyncService database connection loss", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("reruns the sync and completes without alerting", async () => {
    const t = setup();
    t.collections.rebuildAutoCollections.mockRejectedValueOnce(lostConnection());
    const done = t.run();
    await vi.runAllTimersAsync();
    await done;
    expect(t.collections.rebuildAutoCollections).toHaveBeenCalledTimes(2);
    expect(t.statuses()).toEqual(["running", "completed"]);
    expect(t.notifications.create).not.toHaveBeenCalled();
  });

  it("alerts once with a short reason and stores the full error", async () => {
    const t = setup();
    t.collections.rebuildAutoCollections.mockRejectedValue(lostConnection());
    const done = expect(t.run()).rejects.toThrow("not queryable");
    await vi.runAllTimersAsync();
    await done;
    expect(t.collections.rebuildAutoCollections).toHaveBeenCalledTimes(3);
    expect(t.prisma.syncJob.update).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "failed", error: lostConnection().message }),
      }),
    );
    expect(t.notifications.create).toHaveBeenCalledTimes(1);
    expect(t.notifications.create.mock.calls[0][1].body).toBe(
      "library-sync stopped with: Lost connection to the database",
    );
  });

  it("keeps Prisma code frames out of the alert and does not retry", async () => {
    const t = setup();
    t.collections.rebuildAutoCollections.mockRejectedValue(
      Object.assign(
        new Error("Invalid `this.prisma.game.findMany()` invocation in /srv/app.ts:1:1"),
        { clientVersion: "7.9.1", code: "P2022" },
      ),
    );
    await expect(t.run()).rejects.toThrow("Invalid");
    expect(t.collections.rebuildAutoCollections).toHaveBeenCalledTimes(1);
    expect(t.notifications.create.mock.calls[0][1].body).toBe(
      "library-sync stopped with: Database error",
    );
  });

  it("retries a completion write without rerunning the sync", async () => {
    const t = setup();
    t.prisma.user.update.mockRejectedValueOnce(lostConnection());
    const done = t.run();
    await vi.runAllTimersAsync();
    await done;
    expect(t.collections.rebuildAutoCollections).toHaveBeenCalledTimes(1);
    expect(t.notifications.create).not.toHaveBeenCalled();
  });
});
