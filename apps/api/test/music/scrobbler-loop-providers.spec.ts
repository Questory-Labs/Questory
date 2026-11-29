import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ScrobblerLoop } from "../../src/music/scrobbler/scrobbler.loop";
import type { ScrobbleSource, SourceConn } from "../../src/music/scrobbler/scrobbler.types";

function conn(overrides: Partial<SourceConn> = {}): SourceConn {
  return {
    id: "c1",
    userId: "u1",
    provider: "lastfm",
    externalUserId: "user",
    accessToken: "sk",
    refreshToken: null,
    expiresAt: null,
    syncCursor: "1",
    lastSyncedAt: null,
    lastError: null,
    mode: "import",
    ...overrides,
  };
}

function makeSource(
  id: ScrobbleSource["id"],
  poll: ReturnType<typeof vi.fn>,
  extra: Partial<ScrobbleSource> = {},
): ScrobbleSource {
  return {
    id,
    pollIntervalMs: 1,
    maxRps: 5,
    isConfigured: () => true,
    ensureSession: async (c: SourceConn) => c,
    poll: poll as unknown as ScrobbleSource["poll"],
    ...extra,
  };
}

describe("ScrobblerLoop providers and outbox", () => {
  const lastfmPoll = vi.fn();
  const lbPoll = vi.fn();
  const listActive = vi.fn();
  const get = vi.fn();
  const updatePoll = vi.fn();
  const drain = vi.fn();
  const isDomainEnabled = vi.fn();
  const isSourceEnabled = vi.fn();
  const acquireLock = vi.fn();

  function build(sources: ScrobbleSource[]) {
    const loop = new ScrobblerLoop(
      sources,
      { listActive, get, updatePoll } as never,
      { upsertListen: vi.fn() } as never,
      { submit: vi.fn(), clear: vi.fn() } as never,
      { enqueueTrack: vi.fn() } as never,
      { acquireLock } as never,
      { isDomainEnabled, isSourceEnabled } as never,
      { drain } as never,
    );
    vi.spyOn(
      (loop as unknown as { logger: { warn: (m: string) => void } }).logger,
      "warn",
    ).mockImplementation(() => undefined);
    return loop;
  }

  let loop: ScrobblerLoop;

  beforeEach(() => {
    vi.clearAllMocks();
    lastfmPoll.mockResolvedValue({ observations: [], nextCursor: "2" });
    lbPoll.mockResolvedValue({ observations: [], nextCursor: "2" });
    isDomainEnabled.mockResolvedValue(true);
    isSourceEnabled.mockResolvedValue(true);
    acquireLock.mockResolvedValue(true);
    drain.mockResolvedValue(0);
    loop = build([makeSource("lastfm", lastfmPoll), makeSource("listenbrainz", lbPoll)]);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("does not poll providers whose feature flag is disabled", async () => {
    isSourceEnabled.mockImplementation(async (flag: string) => flag !== "listenbrainzScrobbler");
    listActive.mockResolvedValue([
      conn(),
      conn({ id: "c2", userId: "u2", provider: "listenbrainz" }),
    ]);
    await loop.tick();
    expect(lastfmPoll).toHaveBeenCalledTimes(1);
    expect(lbPoll).not.toHaveBeenCalled();
  });

  it("does not poll forward-only connections", async () => {
    listActive.mockResolvedValue([
      conn({ mode: "forward" }),
      conn({ id: "c2", userId: "u2", mode: "both" }),
      conn({ id: "c3", userId: "u3", mode: undefined }),
    ]);
    await loop.tick();
    expect(lastfmPoll).toHaveBeenCalledTimes(2);
    const polled = lastfmPoll.mock.calls.map((call) => (call[0] as SourceConn).id).sort();
    expect(polled).toEqual(["c2", "c3"]);
  });

  it("pollNow ignores forward-only connections and disabled provider flags", async () => {
    get.mockResolvedValue(conn({ mode: "forward" }));
    await loop.pollNow("u1", "lastfm");
    expect(lastfmPoll).not.toHaveBeenCalled();

    get.mockResolvedValue(conn());
    isSourceEnabled.mockResolvedValue(false);
    await loop.pollNow("u1", "lastfm");
    expect(lastfmPoll).not.toHaveBeenCalled();
    expect(get).toHaveBeenCalledTimes(1);
  });

  it("scales the poll interval by the source's maxRps", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-01T00:00:00Z"));
    const slowPoll = vi.fn().mockResolvedValue({ observations: [] });
    const fastPoll = vi.fn().mockResolvedValue({ observations: [] });
    const slow = build([makeSource("lastfm", slowPoll, { maxRps: 1 })]);
    const fast = build([makeSource("listenbrainz", fastPoll, { maxRps: 10 })]);
    const users = ["u1", "u2"];
    listActive.mockImplementation(async () => [
      ...users.map((u) => conn({ id: `lf-${u}`, userId: u })),
      ...users.map((u) => conn({ id: `lb-${u}`, userId: u, provider: "listenbrainz" })),
    ]);

    await slow.tick();
    await fast.tick();
    expect(slowPoll).toHaveBeenCalledTimes(2);
    expect(fastPoll).toHaveBeenCalledTimes(2);

    vi.setSystemTime(Date.now() + 1_500);
    await slow.tick();
    await fast.tick();
    expect(slowPoll).toHaveBeenCalledTimes(2);
    expect(fastPoll).toHaveBeenCalledTimes(4);

    vi.setSystemTime(Date.now() + 1_000);
    await slow.tick();
    expect(slowPoll).toHaveBeenCalledTimes(4);
  });

  it("drains the outbox on every tick", async () => {
    listActive.mockResolvedValue([]);
    await loop.tick();
    await loop.tick();
    expect(drain).toHaveBeenCalledTimes(2);
  });

  it("drains the outbox even when every connection is forward-only", async () => {
    listActive.mockResolvedValue([conn({ mode: "forward" })]);
    await loop.tick();
    expect(drain).toHaveBeenCalledTimes(1);
    expect(lastfmPoll).not.toHaveBeenCalled();
  });

  it("catches outbox drain rejections and still polls", async () => {
    drain.mockRejectedValue(new Error("outbox down"));
    listActive.mockResolvedValue([conn()]);
    await expect(loop.tick()).resolves.toBeUndefined();
    expect(lastfmPoll).toHaveBeenCalledTimes(1);
    const warn = (loop as unknown as { logger: { warn: ReturnType<typeof vi.fn> } }).logger.warn;
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("outbox down"));
  });

  it("does not drain when the music domain is disabled", async () => {
    isDomainEnabled.mockResolvedValue(false);
    await loop.tick();
    expect(drain).not.toHaveBeenCalled();
    expect(listActive).not.toHaveBeenCalled();
  });
});
