import { beforeEach, describe, expect, it, vi } from "vitest";
import { ScrobblerLoop } from "../../src/music/scrobbler/scrobbler.loop";
import { SCROBBLER_AUTH_FAILED } from "../../src/music/scrobbler/scrobbler.constants";
import {
  ScrobblerSessionError,
  type ScrobbleSource,
  type SourceConn,
} from "../../src/music/scrobbler/scrobbler.types";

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
    ...overrides,
  };
}

describe("ScrobblerLoop", () => {
  const poll = vi.fn();
  const ensureSession = vi.fn(async (c: SourceConn) => c);
  const listActive = vi.fn();
  const get = vi.fn();
  const updatePoll = vi.fn();
  const forwardedEchoes = vi.fn();
  const upsertListen = vi.fn();
  const submit = vi.fn();
  const clear = vi.fn();
  const enqueueTrack = vi.fn();
  const acquireLock = vi.fn().mockResolvedValue(true);
  const releaseLock = vi.fn();
  const crossSourceDuplicates = vi.fn();
  const push = vi.fn();
  const flush = vi.fn();
  const buffer = vi.fn(() => ({ push, flush }));

  const source: ScrobbleSource = {
    id: "lastfm",
    pollIntervalMs: 1,
    maxRps: 1,
    isConfigured: () => true,
    ensureSession,
    poll,
  };

  let loop: ScrobblerLoop;

  beforeEach(() => {
    poll.mockReset();
    ensureSession.mockClear();
    listActive.mockReset();
    get.mockReset();
    updatePoll.mockReset();
    forwardedEchoes.mockReset();
    forwardedEchoes.mockResolvedValue(new Set());
    upsertListen.mockReset();
    submit.mockReset();
    clear.mockReset();
    enqueueTrack.mockReset();
    crossSourceDuplicates.mockReset();
    crossSourceDuplicates.mockResolvedValue(new Set());
    releaseLock.mockReset();
    push.mockReset();
    buffer.mockClear();
    acquireLock.mockReset();
    acquireLock.mockResolvedValue(true);
    upsertListen.mockResolvedValue({ track: { id: "t1" } });

    loop = new ScrobblerLoop(
      [source],
      { listActive, get, updatePoll, forwardedEchoes, crossSourceDuplicates } as never,
      { upsertListen } as never,
      { submit, clear } as never,
      { enqueueTrack } as never,
      { acquireLock, releaseLock } as never,
      {
        isDomainEnabled: async () => true,
        isSourceEnabled: async () => true,
      } as never,

      { drain: vi.fn().mockResolvedValue(0) } as never,
      { buffer } as never,
    );
    // First due is startedAt + stagger; freeze start so ticks are always due.
    (loop as unknown as { startedAt: number }).startedAt = 0;
  });

  it("dispatches only connections whose provider is registered", async () => {
    listActive.mockResolvedValue([
      conn(),
      conn({ id: "c2", provider: "spotify", userId: "u2" }),
    ]);
    poll.mockResolvedValue({
      observations: [
        {
          kind: "listen",
          meta: {
            artistName: "A",
            trackName: "B",
            listenedAt: new Date(),
            listenType: "single",
          },
        },
      ],
      nextCursor: "2",
    });
    await loop.tick();
    expect(poll).toHaveBeenCalledTimes(1);
    expect(upsertListen).toHaveBeenCalledTimes(1);
    expect(clear).toHaveBeenCalledWith("u1");
  });

  it("skips playing-now writes when the fingerprint is unchanged", async () => {
    const playing = {
      kind: "playing_now" as const,
      meta: {
        artistName: "A",
        trackName: "Now",
        listenedAt: new Date(),
        listenType: "playing_now",
      },
    };
    get.mockResolvedValue(conn());
    poll.mockResolvedValue({ observations: [playing], nextCursor: "2" });
    await loop.pollNow("u1", "lastfm");
    await loop.pollNow("u1", "lastfm");
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it("drops polled listens that echo a listen Questory forwarded in both mode", async () => {
    const echoed = new Date("2026-11-01T00:00:00Z");
    const fresh = new Date("2026-11-01T00:05:00Z");
    const listen = (listenedAt: Date, trackName: string) => ({
      kind: "listen" as const,
      meta: { artistName: "The Beatles", trackName, listenedAt, listenType: "single" },
    });
    get.mockResolvedValue(conn({ mode: "both" }));
    poll.mockResolvedValue({
      observations: [listen(echoed, "Let It Be"), listen(fresh, "Help!")],
      nextCursor: "2",
    });
    forwardedEchoes.mockResolvedValue(new Set([0]));
    await loop.pollNow("u1", "lastfm");
    expect(forwardedEchoes).toHaveBeenCalledWith("u1", "lastfm", [
      expect.objectContaining({ listenedAt: echoed, trackName: "Let It Be" }),
      expect.objectContaining({ listenedAt: fresh, trackName: "Help!" }),
    ]);
    expect(upsertListen).toHaveBeenCalledTimes(1);
    expect(upsertListen.mock.calls[0][1].trackName).toBe("Help!");
    expect(updatePoll).toHaveBeenCalledWith(
      "c1",
      expect.objectContaining({ syncCursor: "2" }),
      "sk",
    );
  });

  it("checks Questory-marked listens against local records in import mode", async () => {
    const marked = new Date("2026-11-01T00:00:00Z");
    const other = new Date("2026-11-01T00:05:00Z");
    get.mockResolvedValue(conn({ mode: "import" }));
    poll.mockResolvedValue({
      observations: [
        {
          kind: "listen",
          forwardedMarker: true,
          meta: { artistName: "A", trackName: "Echo", listenedAt: marked, listenType: "single" },
        },
        {
          kind: "listen",
          forwardedMarker: true,
          meta: { artistName: "A", trackName: "Elsewhere", listenedAt: other, listenType: "single" },
        },
      ],
      nextCursor: "2",
    });
    forwardedEchoes.mockResolvedValue(new Set([0]));
    await loop.pollNow("u1", "lastfm");
    expect(forwardedEchoes).toHaveBeenCalledWith("u1", "lastfm", [
      expect.objectContaining({ listenedAt: marked, trackName: "Echo" }),
      expect.objectContaining({ listenedAt: other, trackName: "Elsewhere" }),
    ]);
    expect(upsertListen).toHaveBeenCalledTimes(1);
    expect(upsertListen.mock.calls[0][1].trackName).toBe("Elsewhere");
  });

  it("keeps playing-now when the source could not read it", async () => {
    get.mockResolvedValue(conn({ mode: "import" }));
    poll.mockResolvedValue({
      observations: [
        {
          kind: "listen",
          meta: { artistName: "A", trackName: "B", listenedAt: new Date(), listenType: "single" },
        },
      ],
      nextCursor: "2",
      playingNowUnknown: true,
    });
    await loop.pollNow("u1", "lastfm");
    expect(upsertListen).toHaveBeenCalledTimes(1);
    expect(clear).not.toHaveBeenCalled();
  });

  it("does not look up echoes for import-only connections", async () => {
    get.mockResolvedValue(conn({ mode: "import" }));
    poll.mockResolvedValue({ observations: [], nextCursor: "2" });
    await loop.pollNow("u1", "lastfm");
    expect(forwardedEchoes).not.toHaveBeenCalled();
  });

  it("persists auth_failed and does not apply observations", async () => {
    listActive.mockResolvedValue([conn()]);
    poll.mockResolvedValue({
      observations: [
        {
          kind: "listen",
          meta: {
            artistName: "A",
            trackName: "B",
            listenedAt: new Date(),
            listenType: "single",
          },
        },
      ],
      authFailed: true,
    });
    await loop.tick();
    expect(upsertListen).not.toHaveBeenCalled();
    expect(updatePoll).toHaveBeenCalledWith(
      "c1",
      { lastError: SCROBBLER_AUTH_FAILED },
      "sk",
    );
  });

  describe("two connected sources", () => {
    const listen = (trackName: string) => ({
      kind: "listen" as const,
      meta: { artistName: "A", trackName, listenedAt: new Date(), listenType: "single" },
    });
    const spotifyLoop = () => {
      (loop as unknown as { sourcesById: Map<string, ScrobbleSource> }).sourcesById.set("spotify", {
        ...source,
        id: "spotify",
      });
    };

    it("stores only plays the other source has not delivered", async () => {
      get.mockResolvedValue(conn());
      poll.mockResolvedValue({ observations: [listen("Dup"), listen("New")], nextCursor: "2" });
      crossSourceDuplicates.mockResolvedValue(new Set([0]));
      await loop.pollNow("u1", "lastfm");
      expect(upsertListen).toHaveBeenCalledTimes(1);
      expect(upsertListen.mock.calls[0][1].trackName).toBe("New");
      expect(releaseLock).toHaveBeenCalledWith("scrobbler:apply:u1");
    });

    it("keeps the cursor when the other source is being stored", async () => {
      get.mockResolvedValue(conn());
      poll.mockResolvedValue({ observations: [listen("New")], nextCursor: "2" });
      acquireLock.mockImplementation(async (key: string) => !key.startsWith("scrobbler:apply:"));
      await loop.pollNow("u1", "lastfm");
      expect(upsertListen).not.toHaveBeenCalled();
      expect(updatePoll).not.toHaveBeenCalled();
      expect(releaseLock).not.toHaveBeenCalled();
    });

    it.each([
      ["both", 1],
      ["import", 0],
    ])("forwards new Spotify plays in %s mode %i times", async (mode, times) => {
      spotifyLoop();
      get.mockResolvedValue(conn({ provider: "spotify", mode }));
      poll.mockResolvedValue({ observations: [listen("New"), listen("Seen")], nextCursor: "2" });
      upsertListen
        .mockResolvedValueOnce({
          created: true,
          listen: { id: "l1" },
          track: { id: "t1" },
          meta: { trackName: "New" },
        })
        .mockResolvedValueOnce({ created: false, listen: { id: "l2" }, track: { id: "t2" } });
      await loop.pollNow("u1", "spotify");
      expect(push).toHaveBeenCalledTimes(times);
      if (times) expect(push).toHaveBeenCalledWith({ listenId: "l1", meta: { trackName: "New" } });
    });

    it("never forwards plays imported from a scrobbler", async () => {
      get.mockResolvedValue(conn({ mode: "both" }));
      poll.mockResolvedValue({ observations: [listen("New")], nextCursor: "2" });
      await loop.pollNow("u1", "lastfm");
      expect(buffer).not.toHaveBeenCalled();
    });

    it("marks the connection expired when its session cannot be renewed", async () => {
      get.mockResolvedValue(conn());
      ensureSession.mockRejectedValueOnce(new ScrobblerSessionError("expired", "stored"));
      await loop.pollNow("u1", "lastfm");
      expect(updatePoll).toHaveBeenCalledWith("c1", { lastError: SCROBBLER_AUTH_FAILED }, "stored");
    });
  });

  it("enqueues due polls instead of fetching when a queue is attached", async () => {
    const add = vi.fn().mockResolvedValue({});
    (loop as unknown as { queue: { add: typeof add } }).queue = { add };
    listActive.mockResolvedValue([conn()]);
    await loop.tick();
    expect(poll).not.toHaveBeenCalled();
    expect(add).toHaveBeenCalledWith(
      "poll",
      { userId: "u1", provider: "lastfm" },
      expect.objectContaining({ jobId: "poll:lastfm:u1" }),
    );
  });

  it("pollNow enqueues instead of polling when a queue is attached", async () => {
    const add = vi.fn().mockResolvedValue({});
    (loop as unknown as { queue: { add: typeof add } }).queue = { add };
    get.mockResolvedValue(conn());
    await loop.pollNow("u1", "lastfm");
    expect(poll).not.toHaveBeenCalled();
    expect(add).toHaveBeenCalled();
  });

  it("skips ticks when Music or Last.fm is disabled", async () => {
    loop = new ScrobblerLoop(
      [source],
      { listActive, get, updatePoll } as never,
      { upsertListen } as never,
      { submit, clear } as never,
      { enqueueTrack } as never,
      { acquireLock, releaseLock } as never,
      {
        isDomainEnabled: async () => false,
        isSourceEnabled: async () => true,
      } as never,

      { drain: vi.fn().mockResolvedValue(0) } as never,
      { buffer } as never,
    );
    listActive.mockResolvedValue([conn()]);
    await loop.tick();
    expect(poll).not.toHaveBeenCalled();
    expect(listActive).not.toHaveBeenCalled();
  });
});
