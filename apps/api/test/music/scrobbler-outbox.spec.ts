import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ScrobbleOutboxDrain } from "../../src/music/scrobbler/scrobbler.outbox";
import {
  FORWARD_DRAIN_BATCH,
  FORWARD_DRAIN_BUDGET_MS,
  FORWARD_DRAIN_LOCK_KEY,
  FORWARD_MAX_ATTEMPTS,
  SCROBBLER_AUTH_FAILED,
  forwardBackoffMs,
} from "../../src/music/scrobbler/scrobbler.constants";
import { ScrobbleForwardError, type SourceConn } from "../../src/music/scrobbler/scrobbler.types";

const NOW = new Date("2026-06-01T12:00:00Z");

function conn(id: string, provider = "lastfm"): SourceConn {
  return {
    id,
    userId: `user-${id}`,
    provider,
    externalUserId: null,
    accessToken: "sk",
    refreshToken: null,
    expiresAt: null,
    syncCursor: null,
    lastSyncedAt: null,
    lastError: null,
    mode: "forward",
  };
}

function payload(n: number) {
  return JSON.stringify({ artistName: "A", trackName: `T${n}`, listenedAt: n });
}

function row(id: string, connectionId = "c1", attempts = 0, raw = payload(1)) {
  return { id, connectionId, payload: raw, attempts };
}

describe("ScrobbleOutboxDrain", () => {
  const findMany = vi.fn();
  const deleteMany = vi.fn();
  const updateMany = vi.fn();
  const byId = vi.fn();
  const recordForward = vi.fn();
  const submit = vi.fn();
  const batchSize = vi.fn();
  const acquireLock = vi.fn();
  const releaseLock = vi.fn();
  const isDomainEnabled = vi.fn();
  const isSourceEnabled = vi.fn();
  let drain: ScrobbleOutboxDrain;

  beforeEach(() => {
    vi.clearAllMocks();
    acquireLock.mockResolvedValue(true);
    isDomainEnabled.mockResolvedValue(true);
    isSourceEnabled.mockResolvedValue(true);
    byId.mockImplementation(async (id: string) => conn(id));
    batchSize.mockReturnValue(50);
    submit.mockResolvedValue(undefined);
    findMany.mockResolvedValue([]);
    drain = new ScrobbleOutboxDrain(
      { scrobbleOutbox: { findMany, deleteMany, updateMany } } as never,
      { byId, recordForward } as never,
      { submit, batchSize } as never,
      { acquireLock, releaseLock } as never,
      { isDomainEnabled, isSourceEnabled } as never,
    );
    vi.spyOn(
      (drain as unknown as { logger: { warn: (m: string) => void } }).logger,
      "warn",
    ).mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns 0 without locking when music is disabled", async () => {
    isDomainEnabled.mockResolvedValue(false);
    await expect(drain.drain(NOW)).resolves.toBe(0);
    expect(acquireLock).not.toHaveBeenCalled();
  });

  it("returns 0 without querying when the lock is not acquired", async () => {
    acquireLock.mockResolvedValue(false);
    await expect(drain.drain(NOW)).resolves.toBe(0);
    expect(acquireLock).toHaveBeenCalledWith(FORWARD_DRAIN_LOCK_KEY, 120);
    expect(findMany).not.toHaveBeenCalled();
    expect(releaseLock).not.toHaveBeenCalled();
  });

  it("queries due rows for enabled providers in forward modes without auth failures", async () => {
    isSourceEnabled.mockImplementation(async (flag: string) => flag !== "customScrobblers");
    await drain.drain(NOW);
    expect(findMany).toHaveBeenCalledWith({
      where: {
        nextAttemptAt: { lte: NOW },
        connection: {
          is: {
            provider: { in: ["lastfm", "librefm", "listenbrainz"] },
            mode: { in: ["forward", "both"] },
            OR: [{ forwardError: null }, { forwardError: { not: SCROBBLER_AUTH_FAILED } }],
          },
        },
      },
      orderBy: { nextAttemptAt: "asc" },
      take: FORWARD_DRAIN_BATCH,
      select: { id: true, connectionId: true, payload: true, attempts: true },
    });
    expect(releaseLock).toHaveBeenCalledWith(FORWARD_DRAIN_LOCK_KEY);
  });

  it("releases the lock when the query throws", async () => {
    findMany.mockRejectedValue(new Error("db"));
    await expect(drain.drain(NOW)).rejects.toThrow("db");
    expect(releaseLock).toHaveBeenCalledWith(FORWARD_DRAIN_LOCK_KEY);
  });

  it("groups rows per connection, sends in batchSize chunks and deletes on success", async () => {
    batchSize.mockReturnValue(2);
    findMany.mockResolvedValue([
      row("r1", "c1"),
      row("r2", "c2"),
      row("r3", "c1"),
      row("r4", "c1"),
    ]);
    await expect(drain.drain(NOW)).resolves.toBe(4);
    expect(byId).toHaveBeenCalledTimes(2);
    expect(submit).toHaveBeenCalledTimes(3);
    expect(submit.mock.calls[0][0].id).toBe("c1");
    expect(submit.mock.calls[0][1]).toHaveLength(2);
    expect(submit.mock.calls[1][1]).toHaveLength(1);
    expect(submit.mock.calls[2][0].id).toBe("c2");
    expect(deleteMany).toHaveBeenCalledWith({ where: { id: { in: ["r1", "r3"] } } });
    expect(deleteMany).toHaveBeenCalledWith({ where: { id: { in: ["r4"] } } });
    expect(deleteMany).toHaveBeenCalledWith({ where: { id: { in: ["r2"] } } });
    expect(recordForward).toHaveBeenCalledWith(expect.objectContaining({ id: "c1" }), {
      lastForwardedAt: NOW,
      forwardError: null,
    });
    expect(recordForward).toHaveBeenCalledWith(expect.objectContaining({ id: "c2" }), {
      lastForwardedAt: NOW,
      forwardError: null,
    });
  });

  it("skips rows whose connection no longer exists", async () => {
    byId.mockResolvedValue(null);
    findMany.mockResolvedValue([row("r1")]);
    await drain.drain(NOW);
    expect(submit).not.toHaveBeenCalled();
  });

  it("skips connections no longer in a forwarding mode", async () => {
    byId.mockResolvedValue({ ...conn("c1"), mode: "import" });
    findMany.mockResolvedValue([row("r1")]);
    await expect(drain.drain(NOW)).resolves.toBe(0);
    expect(submit).not.toHaveBeenCalled();
  });

  it("deletes rows with invalid payloads and sends the rest", async () => {
    findMany.mockResolvedValue([
      row("bad1", "c1", 0, "{not json"),
      row("bad2", "c1", 0, JSON.stringify({ artistName: "A" })),
      row("bad3", "c1", 0, "null"),
      row("ok", "c1"),
    ]);
    await expect(drain.drain(NOW)).resolves.toBe(1);
    expect(deleteMany).toHaveBeenCalledWith({ where: { id: { in: ["bad1", "bad2", "bad3"] } } });
    expect(submit).toHaveBeenCalledWith(expect.objectContaining({ id: "c1" }), [
      JSON.parse(payload(1)),
    ]);
  });

  it("does not record a forward when only invalid rows existed", async () => {
    findMany.mockResolvedValue([row("bad", "c1", 0, "[]")]);
    await drain.drain(NOW);
    expect(submit).not.toHaveBeenCalled();
    expect(recordForward).not.toHaveBeenCalled();
  });

  it("deletes only accepted rows and retries ones the provider deferred", async () => {
    batchSize.mockReturnValue(3);
    submit.mockResolvedValueOnce([1]);
    findMany.mockResolvedValue([row("r1", "c1", 0), row("r2", "c1", 0), row("r3", "c1", 0)]);
    await expect(drain.drain(NOW)).resolves.toBe(2);
    expect(deleteMany).toHaveBeenCalledWith({ where: { id: { in: ["r1", "r3"] } } });
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: { in: ["r2"] } },
      data: expect.objectContaining({ attempts: 1 }),
    });
    expect(deleteMany).not.toHaveBeenCalledWith({ where: { id: { in: ["r2"] } } });
  });

  it("increments attempts with backoff on transient failure and stops the connection", async () => {
    batchSize.mockReturnValue(2);
    submit.mockRejectedValueOnce(new Error("502 bad gateway"));
    findMany.mockResolvedValue([row("r1", "c1", 0), row("r2", "c1", 3), row("r3", "c1", 0)]);
    await expect(drain.drain(NOW)).resolves.toBe(0);
    expect(submit).toHaveBeenCalledTimes(1);
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: { in: ["r1"] } },
      data: {
        attempts: 1,
        lastError: "502 bad gateway",
        nextAttemptAt: new Date(NOW.getTime() + forwardBackoffMs(1)),
      },
    });
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: { in: ["r2"] } },
      data: {
        attempts: 4,
        lastError: "502 bad gateway",
        nextAttemptAt: new Date(NOW.getTime() + forwardBackoffMs(4)),
      },
    });
    expect(deleteMany).not.toHaveBeenCalled();
    expect(recordForward).not.toHaveBeenCalled();
  });

  it("deletes rows reaching FORWARD_MAX_ATTEMPTS and records the forward error", async () => {
    submit.mockRejectedValue(new Error("timeout"));
    findMany.mockResolvedValue([
      row("old", "c1", FORWARD_MAX_ATTEMPTS - 1),
      row("fresh", "c1", 0),
    ]);
    await drain.drain(NOW);
    expect(deleteMany).toHaveBeenCalledWith({ where: { id: { in: ["old"] } } });
    expect(recordForward).toHaveBeenCalledWith(expect.objectContaining({ id: "c1" }), {
      forwardError: "timeout",
    });
    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: { in: ["fresh"] } } }),
    );
  });

  it("truncates long error messages", async () => {
    submit.mockRejectedValue(new Error("x".repeat(2000)));
    findMany.mockResolvedValue([row("r1")]);
    await drain.drain(NOW);
    expect(updateMany.mock.calls[0][0].data.lastError).toHaveLength(500);
  });

  it("marks auth failures without burning attempts", async () => {
    submit.mockRejectedValue(new ScrobbleForwardError("Invalid session key", true));
    findMany.mockResolvedValue([row("r1", "c1", FORWARD_MAX_ATTEMPTS - 1)]);
    await expect(drain.drain(NOW)).resolves.toBe(0);
    expect(recordForward).toHaveBeenCalledWith(expect.objectContaining({ id: "c1" }), {
      forwardError: SCROBBLER_AUTH_FAILED,
    });
    expect(updateMany).not.toHaveBeenCalled();
    expect(deleteMany).not.toHaveBeenCalled();
  });

  it("records partial success before a later chunk fails", async () => {
    batchSize.mockReturnValue(1);
    submit.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("503"));
    findMany.mockResolvedValue([row("r1"), row("r2"), row("r3")]);
    await expect(drain.drain(NOW)).resolves.toBe(1);
    expect(submit).toHaveBeenCalledTimes(2);
    expect(deleteMany).toHaveBeenCalledWith({ where: { id: { in: ["r1"] } } });
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: { in: ["r2"] } } }),
    );
    expect(recordForward).toHaveBeenCalledWith(expect.objectContaining({ id: "c1" }), {
      lastForwardedAt: NOW,
      forwardError: null,
    });
  });

  it("keeps the dropped-listen error after a partial success", async () => {
    batchSize.mockReturnValue(1);
    submit.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("timeout"));
    findMany.mockResolvedValue([row("r1"), row("r2", "c1", FORWARD_MAX_ATTEMPTS - 1)]);
    await expect(drain.drain(NOW)).resolves.toBe(1);
    expect(deleteMany).toHaveBeenCalledWith({ where: { id: { in: ["r2"] } } });
    const updates = recordForward.mock.calls.map((c) => c[1]);
    expect(updates).toEqual([{ forwardError: "timeout" }, { lastForwardedAt: NOW }]);
  });

  it("keeps the auth pause after a partial success", async () => {
    batchSize.mockReturnValue(1);
    submit
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new ScrobbleForwardError("Invalid session key", true));
    findMany.mockResolvedValue([row("r1"), row("r2")]);
    await drain.drain(NOW);
    const updates = recordForward.mock.calls.map((c) => c[1]);
    expect(updates).toEqual([{ forwardError: SCROBBLER_AUTH_FAILED }, { lastForwardedAt: NOW }]);
  });

  it("stops draining further connections once the time budget is spent", async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(NOW);
      submit.mockImplementation(async () => {
        vi.setSystemTime(Date.now() + FORWARD_DRAIN_BUDGET_MS + 1);
      });
      findMany.mockResolvedValue([row("r1", "c1"), row("r2", "c2"), row("r3", "c3")]);
      await expect(drain.drain(NOW)).resolves.toBe(1);
      expect(byId).toHaveBeenCalledTimes(1);
      expect(submit).toHaveBeenCalledTimes(1);
      expect(releaseLock).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
