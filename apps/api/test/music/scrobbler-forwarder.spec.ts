import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ScrobbleForwarder,
  toForwardListen,
  type ForwardItem,
} from "../../src/music/scrobbler/scrobbler.forwarder";
import { FORWARD_ENQUEUE_CHUNK } from "../../src/music/scrobbler/scrobbler.constants";
import type { IncomingListenMeta } from "../../src/music/catalog/catalog.service";

function meta(overrides: Partial<IncomingListenMeta> = {}): IncomingListenMeta {
  return {
    artistName: "A",
    trackName: "B",
    listenedAt: new Date("2026-01-01T00:00:00Z"),
    listenType: "single",
    ...overrides,
  };
}

function item(id: string, overrides: Partial<IncomingListenMeta> = {}): ForwardItem {
  return { listenId: id, meta: meta(overrides) };
}

describe("ScrobbleForwarder", () => {
  const forwardTarget = vi.fn();
  const byId = vi.fn();
  const targetsNowPlaying = vi.fn();
  const isDomainEnabled = vi.fn();
  const isSourceEnabled = vi.fn();
  const findMany = vi.fn();
  const createMany = vi.fn();
  const create = vi.fn();
  let forwarder: ScrobbleForwarder;

  beforeEach(() => {
    vi.clearAllMocks();
    forwardTarget.mockResolvedValue({ id: "c1", provider: "lastfm" });
    isDomainEnabled.mockResolvedValue(true);
    isSourceEnabled.mockResolvedValue(true);
    findMany.mockResolvedValue([]);
    createMany.mockImplementation(async (args: { data: unknown[] }) => ({
      count: args.data.length,
    }));
    forwarder = new ScrobbleForwarder(
      { scrobbleOutbox: { findMany, createMany, create } } as never,
      { forwardTarget, byId } as never,
      { nowPlaying: targetsNowPlaying } as never,
      { isDomainEnabled, isSourceEnabled } as never,
    );
  });

  it("toForwardListen converts dates to unix seconds and drops empty mbids", () => {
    expect(toForwardListen(meta({ artistMbids: [] }))).toEqual({
      artistName: "A",
      trackName: "B",
      releaseName: null,
      listenedAt: 1767225600,
      durationMs: null,
      recordingMbid: null,
      releaseMbid: null,
      artistMbids: undefined,
    });
  });

  describe("enqueue", () => {
    it("returns 0 for empty input without resolving a target", async () => {
      await expect(forwarder.enqueue("u1", [])).resolves.toBe(0);
      expect(forwardTarget).not.toHaveBeenCalled();
    });

    it("returns 0 when there is no forward target", async () => {
      forwardTarget.mockResolvedValue(null);
      await expect(forwarder.enqueue("u1", [item("l1")])).resolves.toBe(0);
      expect(createMany).not.toHaveBeenCalled();
    });

    it("returns 0 when the music domain is disabled", async () => {
      isDomainEnabled.mockResolvedValue(false);
      await expect(forwarder.enqueue("u1", [item("l1")])).resolves.toBe(0);
      expect(createMany).not.toHaveBeenCalled();
    });

    it("returns 0 when the provider flag is disabled", async () => {
      forwardTarget.mockResolvedValue({ id: "c1", provider: "listenbrainz_custom" });
      isSourceEnabled.mockResolvedValue(false);
      await expect(forwarder.enqueue("u1", [item("l1")])).resolves.toBe(0);
      expect(isSourceEnabled).toHaveBeenCalledWith("customScrobblers");
      expect(createMany).not.toHaveBeenCalled();
    });

    it.each([
      ["lastfm_json", "lastfm"],
      ["listenbrainz_zip", "listenbrainz"],
    ])("skips %s imports when forwarding to %s", async (importSource, provider) => {
      forwardTarget.mockResolvedValue({ id: "c1", provider });
      await expect(
        forwarder.enqueue("u1", [item("l1")], { importSource }),
      ).resolves.toBe(0);
      expect(createMany).not.toHaveBeenCalled();
    });

    it("forwards imports whose origin differs from the target", async () => {
      forwardTarget.mockResolvedValue({ id: "c1", provider: "listenbrainz" });
      await expect(
        forwarder.enqueue("u1", [item("l1")], { importSource: "lastfm_json" }),
      ).resolves.toBe(1);
    });

    it("drops items submitted by this provider's own scrobbler client", async () => {
      await forwarder.enqueue("u1", [
        item("l1", { submissionClient: "questory_lastfm" }),
        item("l2", { submissionClient: "questory_listenbrainz" }),
        item("l3"),
      ]);
      const data = createMany.mock.calls[0][0].data as Array<{ dedupKey: string }>;
      expect(data.map((d) => d.dedupKey)).toEqual(["l2", "l3"]);
    });

    it("filters existing and duplicate dedup keys before createMany", async () => {
      findMany.mockResolvedValue([{ dedupKey: "l1" }]);
      const queued = await forwarder.enqueue("u1", [item("l1"), item("l2"), item("l2")]);
      expect(findMany).toHaveBeenCalledWith({
        where: { connectionId: "c1", dedupKey: { in: ["l1", "l2", "l2"] } },
        select: { dedupKey: true },
      });
      expect(createMany).toHaveBeenCalledWith({
        data: [
          {
            connectionId: "c1",
            dedupKey: "l2",
            payload: JSON.stringify(toForwardListen(meta())),
          },
        ],
      });
      expect(queued).toBe(1);
    });

    it("falls back to per-row inserts when a concurrent enqueue wins the unique constraint", async () => {
      createMany.mockRejectedValueOnce(Object.assign(new Error("unique"), { code: "P2002" }));
      create
        .mockRejectedValueOnce(Object.assign(new Error("unique"), { code: "P2002" }))
        .mockResolvedValueOnce({});
      await expect(forwarder.enqueue("u1", [item("l1"), item("l2")])).resolves.toBe(1);
      expect(create.mock.calls.map((c) => c[0].data.dedupKey)).toEqual(["l1", "l2"]);
    });

    it("rethrows non-unique insert errors", async () => {
      createMany.mockRejectedValueOnce(new Error("db down"));
      await expect(forwarder.enqueue("u1", [item("l1")])).rejects.toThrow("db down");
      expect(create).not.toHaveBeenCalled();
    });

    it("keeps queueing while the connection is auth_failed", async () => {
      forwardTarget.mockResolvedValue({ id: "c1", provider: "lastfm", authFailed: true });
      await expect(forwarder.enqueue("u1", [item("l1")])).resolves.toBe(1);
    });

    it("skips createMany when every key already exists", async () => {
      findMany.mockResolvedValue([{ dedupKey: "l1" }]);
      await expect(forwarder.enqueue("u1", [item("l1")])).resolves.toBe(0);
      expect(createMany).not.toHaveBeenCalled();
    });

    it("chunks lookups and inserts at FORWARD_ENQUEUE_CHUNK", async () => {
      const items = Array.from({ length: FORWARD_ENQUEUE_CHUNK + 3 }, (_, i) => item(`l${i}`));
      const queued = await forwarder.enqueue("u1", items);
      expect(findMany).toHaveBeenCalledTimes(2);
      expect(createMany).toHaveBeenCalledTimes(2);
      expect(createMany.mock.calls[0][0].data).toHaveLength(FORWARD_ENQUEUE_CHUNK);
      expect(createMany.mock.calls[1][0].data).toHaveLength(3);
      expect(queued).toBe(FORWARD_ENQUEUE_CHUNK + 3);
    });
  });

  describe("buffer", () => {
    it("auto-flushes when the chunk size is reached and flush sends the remainder", async () => {
      const buf = forwarder.buffer("u1", { importSource: "koito_db" });
      for (let i = 0; i < FORWARD_ENQUEUE_CHUNK; i++) await buf.push(item(`l${i}`));
      expect(createMany).toHaveBeenCalledTimes(1);
      await buf.push(item("extra"));
      expect(createMany).toHaveBeenCalledTimes(1);
      await buf.flush();
      expect(createMany).toHaveBeenCalledTimes(2);
      expect(createMany.mock.calls[1][0].data).toHaveLength(1);
      await buf.flush();
      expect(createMany).toHaveBeenCalledTimes(2);
    });

    it("applies the origin to buffered batches", async () => {
      const buf = forwarder.buffer("u1", { importSource: "lastfm_json" });
      await buf.push(item("l1"));
      await buf.flush();
      expect(createMany).not.toHaveBeenCalled();
    });

    it("logs and swallows enqueue errors", async () => {
      createMany.mockRejectedValue(new Error("db down"));
      const warn = vi
        .spyOn((forwarder as unknown as { logger: { warn: (m: string) => void } }).logger, "warn")
        .mockImplementation(() => undefined);
      const buf = forwarder.buffer("u1");
      await buf.push(item("l1"));
      await expect(buf.flush()).resolves.toBeUndefined();
      expect(warn).toHaveBeenCalledWith(expect.stringContaining("db down"));
    });
  });

  describe("nowPlaying", () => {
    const conn = { id: "c1", userId: "u1", provider: "lastfm", mode: "forward" };

    it("forwards now-playing to the active target", async () => {
      byId.mockResolvedValue(conn);
      await forwarder.nowPlaying("u1", meta());
      expect(byId).toHaveBeenCalledWith("c1");
      expect(targetsNowPlaying).toHaveBeenCalledWith(conn, toForwardListen(meta()));
    });

    it("skips now-playing while the connection is auth_failed", async () => {
      forwardTarget.mockResolvedValueOnce({ id: "c1", provider: "lastfm", authFailed: true });
      await forwarder.nowPlaying("u1", meta());
      expect(targetsNowPlaying).not.toHaveBeenCalled();
    });

    it("skips when there is no target or it came from this provider", async () => {
      forwardTarget.mockResolvedValueOnce(null);
      await forwarder.nowPlaying("u1", meta());
      await forwarder.nowPlaying("u1", meta({ submissionClient: "questory_lastfm" }));
      expect(targetsNowPlaying).not.toHaveBeenCalled();
    });

    it("skips when the loaded connection no longer forwards", async () => {
      byId.mockResolvedValue({ ...conn, mode: "import" });
      await forwarder.nowPlaying("u1", meta());
      expect(targetsNowPlaying).not.toHaveBeenCalled();
    });

    it("skips when the connection vanished", async () => {
      byId.mockResolvedValue(null);
      await forwarder.nowPlaying("u1", meta());
      expect(targetsNowPlaying).not.toHaveBeenCalled();
    });

    it("swallows provider failures", async () => {
      byId.mockResolvedValue(conn);
      targetsNowPlaying.mockRejectedValue(new Error("503"));
      await expect(forwarder.nowPlaying("u1", meta())).resolves.toBeUndefined();
    });
  });
});
