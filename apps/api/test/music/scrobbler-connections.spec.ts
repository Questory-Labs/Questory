import { ConflictException, NotFoundException } from "@nestjs/common";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ScrobblerConnections } from "../../src/music/scrobbler/scrobbler.connections";
import {
  SCROBBLER_AUTH_FAILED,
  forwardTargetCacheKey,
  nativeCacheKey,
} from "../../src/music/scrobbler/scrobbler.constants";
import { decryptSecret } from "../../src/music/scrobbler/scrobbler-crypto";

type Row = Record<string, unknown>;

function row(overrides: Row = {}): Row {
  return {
    id: "c1",
    userId: "u1",
    provider: "lastfm",
    externalUserId: "user",
    accessToken: "sk",
    refreshToken: null,
    expiresAt: null,
    syncCursor: null,
    lastSyncedAt: null,
    lastError: null,
    mode: "import",
    forwardError: null,
    ...overrides,
  };
}

describe("ScrobblerConnections", () => {
  const cacheStore = new Map<string, unknown>();
  const cache = {
    getJson: vi.fn(async (key: string) => cacheStore.get(key) ?? null),
    setJson: vi.fn(async (key: string, value: unknown) => {
      cacheStore.set(key, value);
    }),
    del: vi.fn(async (key: string) => {
      cacheStore.delete(key);
    }),
  };
  const tx = {
    sourceConnection: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      upsert: vi.fn(),
    },
  };
  const prisma = {
    $transaction: vi.fn(async (fn: (t: typeof tx) => unknown, _opts?: unknown) => fn(tx)),
    sourceConnection: {
      findFirst: vi.fn(),
      count: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    scrobbleOutbox: { count: vi.fn() },
    listen: { findMany: vi.fn() },
  };
  let connections: ScrobblerConnections;

  beforeEach(() => {
    cacheStore.clear();
    vi.clearAllMocks();
    tx.sourceConnection.findFirst.mockResolvedValue(null);
    tx.sourceConnection.upsert.mockImplementation(async (args: { create: Row }) => row(args.create));
    connections = new ScrobblerConnections(prisma as never, cache as never);
  });

  describe("upsert", () => {
    it("runs in a serializable transaction", async () => {
      await connections.upsert({ userId: "u1", provider: "lastfm", accessToken: "sk" });
      expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
        isolationLevel: "Serializable",
      });
    });

    it("rejects with 409 when a different connect provider exists", async () => {
      tx.sourceConnection.findFirst.mockResolvedValue({ provider: "lastfm" });
      const err = await connections
        .upsert({ userId: "u1", provider: "listenbrainz", accessToken: "tok" })
        .catch((e: unknown) => e);
      expect(err).toBeInstanceOf(ConflictException);
      expect((err as ConflictException).message).toBe("Disconnect Last.fm first");
      expect(tx.sourceConnection.upsert).not.toHaveBeenCalled();
    });

    it("excludes the same provider from the conflict lookup and upserts on reconnect", async () => {
      await connections.upsert({ userId: "u1", provider: "librefm", accessToken: "sk" });
      expect(tx.sourceConnection.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            userId: "u1",
            provider: { in: expect.arrayContaining(["lastfm", "listenbrainz"]), not: "librefm" },
          },
        }),
      );
      expect(tx.sourceConnection.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId_provider: { userId: "u1", provider: "librefm" } },
        }),
      );
    });

    it("checks streaming services separately from scrobblers", async () => {
      await connections.upsert({ userId: "u1", provider: "spotify", accessToken: "sk" });
      expect(tx.sourceConnection.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: "u1", provider: { in: ["spotify"], not: "spotify" } },
        }),
      );
      expect(tx.sourceConnection.upsert).toHaveBeenCalled();
    });

    it("clears lastError and forwardError and encrypts secrets", async () => {
      await connections.upsert({
        userId: "u1",
        provider: "lastfm_custom",
        accessToken: "sk",
        refreshToken: "rt",
        baseUrl: "https://scrobble.example/2.0/",
        credentials: { apiKey: "k", apiSecret: "s" },
        mode: "both",
      });
      const args = tx.sourceConnection.upsert.mock.calls[0][0] as { create: Row; update: Row };
      for (const fields of [args.create, args.update]) {
        expect(fields.lastError).toBeNull();
        expect(fields.forwardError).toBeNull();
        expect(fields.mode).toBe("both");
        expect(fields.accessToken).not.toBe("sk");
        expect(decryptSecret(fields.accessToken as string)).toBe("sk");
        expect(decryptSecret(fields.refreshToken as string)).toBe("rt");
        expect(JSON.parse(decryptSecret(fields.credentials as string))).toEqual({
          apiKey: "k",
          apiSecret: "s",
        });
      }
    });

    it("omits mode from the update when not provided and preserves syncCursor", async () => {
      await connections.upsert({ userId: "u1", provider: "lastfm", accessToken: "sk" });
      const args = tx.sourceConnection.upsert.mock.calls[0][0] as { create: Row; update: Row };
      expect(args.update).not.toHaveProperty("mode");
      expect(args.update).not.toHaveProperty("syncCursor");
      expect(args.create.syncCursor).toBeNull();
      expect(args.update.credentials).toBeNull();
    });

    it("keeps syncCursor on a same-account token refresh", async () => {
      tx.sourceConnection.findUnique.mockResolvedValue({ externalUserId: "rj", baseUrl: null });
      await connections.upsert({ userId: "u1", provider: "listenbrainz", accessToken: "t2", externalUserId: "rj" });
      const args = tx.sourceConnection.upsert.mock.calls[0][0] as { update: Row };
      expect(args.update).not.toHaveProperty("syncCursor");
    });

    it("clears syncCursor when the remote account or server changes", async () => {
      tx.sourceConnection.findUnique.mockResolvedValue({ externalUserId: "rj", baseUrl: "https://a.example" });
      await connections.upsert({
        userId: "u1",
        provider: "listenbrainz_custom",
        accessToken: "t",
        externalUserId: "rj",
        baseUrl: "https://b.example",
      });
      await connections.upsert({ userId: "u1", provider: "listenbrainz", accessToken: "t", externalUserId: "other" });
      for (const call of tx.sourceConnection.upsert.mock.calls) {
        expect((call[0] as { update: Row }).update.syncCursor).toBeNull();
      }
    });

    it("invalidates list, native and forward caches", async () => {
      await connections.upsert({ userId: "u1", provider: "lastfm", accessToken: "sk" });
      expect(cache.del).toHaveBeenCalledWith("scrobbler:connections");
      expect(cache.del).toHaveBeenCalledWith(nativeCacheKey("u1"));
      expect(cache.del).toHaveBeenCalledWith(forwardTargetCacheKey("u1"));
    });
  });

  describe("updatePoll", () => {
    it("writes only while the connection still holds the polled token", async () => {
      prisma.sourceConnection.updateMany.mockResolvedValueOnce({ count: 0 });
      await expect(connections.updatePoll("c1", { syncCursor: "9" }, "old")).resolves.toBe(false);
      expect(prisma.sourceConnection.updateMany).toHaveBeenCalledWith({
        where: { id: "c1", accessToken: "old" },
        data: { syncCursor: "9" },
      });
      prisma.sourceConnection.updateMany.mockResolvedValueOnce({ count: 1 });
      await expect(connections.updatePoll("c1", { lastError: null })).resolves.toBe(true);
      expect(prisma.sourceConnection.updateMany).toHaveBeenLastCalledWith({
        where: { id: "c1" },
        data: { lastError: null },
      });
    });
  });

  describe("setMode", () => {
    it("throws 404 when no connection is active", async () => {
      prisma.sourceConnection.findFirst.mockResolvedValue(null);
      await expect(connections.setMode("u1", "forward")).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(prisma.sourceConnection.update).not.toHaveBeenCalled();
    });

    it("updates mode, clears forwardError and invalidates the forward cache", async () => {
      prisma.sourceConnection.findFirst.mockResolvedValue(row({ forwardError: "boom" }));
      prisma.sourceConnection.update.mockResolvedValue(row({ mode: "forward" }));
      cacheStore.set(forwardTargetCacheKey("u1"), { target: null });
      const result = await connections.setMode("u1", "forward");
      expect(prisma.sourceConnection.update).toHaveBeenCalledWith({
        where: { id: "c1" },
        data: { mode: "forward", forwardError: null },
      });
      expect(result.mode).toBe("forward");
      expect(cacheStore.has(forwardTargetCacheKey("u1"))).toBe(false);
    });

    it("keeps an auth_failed forwardError so the dead session is not retried", async () => {
      prisma.sourceConnection.findFirst.mockResolvedValue(
        row({ forwardError: SCROBBLER_AUTH_FAILED }),
      );
      prisma.sourceConnection.update.mockResolvedValue(
        row({ mode: "both", forwardError: SCROBBLER_AUTH_FAILED }),
      );
      const result = await connections.setMode("u1", "both");
      expect(prisma.sourceConnection.update).toHaveBeenCalledWith({
        where: { id: "c1" },
        data: { mode: "both" },
      });
      expect(result.forwardError).toBe(SCROBBLER_AUTH_FAILED);
    });
  });

  describe("hasNative", () => {
    function countByMode(rows: Row[]) {
      prisma.sourceConnection.count.mockImplementation(
        async (args: { where: { mode: { in: string[] } } }) =>
          rows.filter((r) => args.where.mode.in.includes(r.mode as string)).length,
      );
    }

    it.each([
      ["import", true],
      ["both", true],
      ["forward", false],
    ])("mode %s → %s", async (mode, expected) => {
      countByMode([row({ mode })]);
      await expect(connections.hasNative("u1")).resolves.toBe(expected);
      expect(cache.setJson).toHaveBeenCalledWith(nativeCacheKey("u1"), expected, 30);
    });

    it("returns the cached value without querying", async () => {
      cacheStore.set(nativeCacheKey("u1"), false);
      await expect(connections.hasNative("u1")).resolves.toBe(false);
      expect(prisma.sourceConnection.count).not.toHaveBeenCalled();
    });
  });

  describe("forwardTarget", () => {
    it.each([
      ["forward", null, true],
      ["both", null, true],
      ["both", "timeout", true],
      ["import", null, false],
      ["forward", SCROBBLER_AUTH_FAILED, true],
    ])("mode %s forwardError %s → target %s", async (mode, forwardError, has) => {
      prisma.sourceConnection.findFirst.mockResolvedValue(
        row({ provider: "listenbrainz", mode, forwardError }),
      );
      const target = await connections.forwardTarget("u1");
      expect(target).toEqual(
        has
          ? {
              id: "c1",
              provider: "listenbrainz",
              authFailed: forwardError === SCROBBLER_AUTH_FAILED,
            }
          : null,
      );
      expect(cache.setJson).toHaveBeenCalledWith(forwardTargetCacheKey("u1"), { target }, 30);
    });

    it("drops a cache write that raced a mode change", async () => {
      prisma.sourceConnection.findFirst
        .mockResolvedValueOnce(row({ provider: "listenbrainz", mode: "forward" }))
        .mockResolvedValueOnce(row({ provider: "listenbrainz", mode: "import" }));
      await expect(connections.forwardTarget("u1")).resolves.toBeNull();
      expect(cacheStore.has(forwardTargetCacheKey("u1"))).toBe(false);
    });

    it("returns null when nothing is connected", async () => {
      prisma.sourceConnection.findFirst.mockResolvedValue(null);
      await expect(connections.forwardTarget("u1")).resolves.toBeNull();
    });

    it("serves cached targets, including cached null", async () => {
      cacheStore.set(forwardTargetCacheKey("u1"), { target: { id: "c9", provider: "lastfm" } });
      await expect(connections.forwardTarget("u1")).resolves.toEqual({
        id: "c9",
        provider: "lastfm",
      });
      cacheStore.set(forwardTargetCacheKey("u1"), { target: null });
      await expect(connections.forwardTarget("u1")).resolves.toBeNull();
      expect(prisma.sourceConnection.findFirst).not.toHaveBeenCalled();
    });
  });

  describe("forwardedEchoes", () => {
    const t = new Date("2026-11-01T00:00:00Z");
    const local = (title: string, artist: string, recordingMbid: string | null = null) => ({
      listenedAt: t,
      track: { title, recordingMbid, artist: { name: artist } },
    });
    const remote = (trackName: string, artistName: string, recordingMbid?: string) => ({
      listenedAt: t,
      trackName,
      artistName,
      recordingMbid,
    });

    it("matches same-instant listens of the same track that this provider did not import", async () => {
      prisma.listen.findMany.mockResolvedValue([local("Let It Be", "The Beatles")]);
      const echoes = await connections.forwardedEchoes("u1", "lastfm", [
        remote("let it  be", "the beatles"),
      ]);
      expect(prisma.listen.findMany).toHaveBeenCalledWith({
        where: {
          userId: "u1",
          AND: [
            { OR: [{ listenedAt: { gte: t, lt: new Date(t.getTime() + 1000) } }] },
            { OR: [{ submissionClient: null }, { submissionClient: { not: "questory_lastfm" } }] },
          ],
        },
        select: {
          listenedAt: true,
          track: {
            select: { title: true, recordingMbid: true, artist: { select: { name: true } } },
          },
        },
      });
      expect(echoes).toEqual(new Set([0]));
    });

    it("keeps a different track logged at the same instant", async () => {
      prisma.listen.findMany.mockResolvedValue([local("Let It Be", "The Beatles")]);
      const echoes = await connections.forwardedEchoes("u1", "lastfm", [
        remote("Bohemian Rhapsody", "Queen"),
        remote("Let It Be", "The Beatles"),
      ]);
      expect(echoes).toEqual(new Set([1]));
    });

    it("requires both artist and title to match without MBIDs", async () => {
      prisma.listen.findMany.mockResolvedValue([local("Let It Be", "The Beatles")]);
      const echoes = await connections.forwardedEchoes("u1", "lastfm", [
        remote("Let It Be", "Aretha Franklin"),
        remote("Help!", "The Beatles"),
      ]);
      expect(echoes).toEqual(new Set());
    });

    it("matches a stored listen with sub-second precision to the forwarded whole second", async () => {
      prisma.listen.findMany.mockResolvedValue([
        { ...local("Let It Be", "The Beatles"), listenedAt: new Date(t.getTime() + 734) },
      ]);
      const echoes = await connections.forwardedEchoes("u1", "lastfm", [
        remote("Let It Be", "The Beatles"),
      ]);
      expect(echoes).toEqual(new Set([0]));
    });

    it("decides by recording MBID when both sides have one", async () => {
      prisma.listen.findMany.mockResolvedValue([local("Let It Be", "The Beatles", "mbid-a")]);
      const echoes = await connections.forwardedEchoes("u1", "lastfm", [
        remote("Let It Be", "The Beatles", "mbid-b"),
        remote("Something Else", "Other", "mbid-a"),
      ]);
      expect(echoes).toEqual(new Set([1]));
    });

    it("skips the query when there are no listens", async () => {
      await expect(connections.forwardedEchoes("u1", "lastfm", [])).resolves.toEqual(new Set());
      expect(prisma.listen.findMany).not.toHaveBeenCalled();
    });
  });

  describe("connectionStatus", () => {
    it("reports pending forwards for the active connection", async () => {
      const forwarded = new Date("2026-01-01T00:00:00Z");
      prisma.sourceConnection.findFirst.mockResolvedValue(
        row({ mode: "both", baseUrl: null, lastForwardedAt: forwarded }),
      );
      prisma.scrobbleOutbox.count.mockResolvedValue(7);
      const status = await connections.connectionStatus("u1");
      expect(prisma.scrobbleOutbox.count).toHaveBeenCalledWith({ where: { connectionId: "c1" } });
      expect(status).toMatchObject({
        provider: "lastfm",
        mode: "both",
        username: "user",
        forwardError: null,
        lastForwardedAt: forwarded.toISOString(),
        pendingForwards: 7,
      });
    });

    it("returns null when not connected", async () => {
      prisma.sourceConnection.findFirst.mockResolvedValue(null);
      await expect(connections.connectionStatus("u1")).resolves.toBeNull();
      expect(prisma.scrobbleOutbox.count).not.toHaveBeenCalled();
    });
  });

  it("recordForward updates the row and drops the forward cache key", async () => {
    cacheStore.set(forwardTargetCacheKey("u1"), { target: null });
    const at = new Date();
    await connections.recordForward({ id: "c1", userId: "u1" }, { lastForwardedAt: at });
    expect(prisma.sourceConnection.update).toHaveBeenCalledWith({
      where: { id: "c1" },
      data: { lastForwardedAt: at },
    });
    expect(cacheStore.has(forwardTargetCacheKey("u1"))).toBe(false);
  });
});
