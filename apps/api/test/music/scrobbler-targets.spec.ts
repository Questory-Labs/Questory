import { beforeEach, describe, expect, it, vi } from "vitest";
import { LastFmApiError } from "../../src/music/scrobbler/audioscrobbler/audioscrobbler.client";
import { ScrobbleTargets } from "../../src/music/scrobbler/scrobbler.targets";
import {
  AUDIOSCROBBLER_SCROBBLE_BATCH,
  LISTENBRAINZ_SUBMIT_BATCH,
} from "../../src/music/scrobbler/scrobbler.constants";
import {
  ScrobbleForwardError,
  type ForwardListen,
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
    syncCursor: null,
    lastSyncedAt: null,
    lastError: null,
    ...overrides,
  };
}

function listen(n = 0): ForwardListen {
  return { artistName: "A", trackName: `T${n}`, listenedAt: 1_700_000_000 + n };
}

describe("ScrobbleTargets", () => {
  const lbEndpoint = { baseUrl: "https://lb.example", token: "tok", guarded: false };
  const scrobble = vi.fn();
  const updateNowPlaying = vi.fn();
  const client = { scrobble, updateNowPlaying };
  const endpoints = {
    listenbrainz: vi.fn(),
    audioscrobbler: vi.fn(),
  };
  const lbSubmit = vi.fn();
  const sessionKey = vi.fn(() => "session-key");
  let targets: ScrobbleTargets;

  beforeEach(() => {
    vi.clearAllMocks();
    endpoints.listenbrainz.mockReturnValue(lbEndpoint);
    endpoints.audioscrobbler.mockReturnValue(client);
    lbSubmit.mockResolvedValue(undefined);
    scrobble.mockResolvedValue(undefined);
    updateNowPlaying.mockResolvedValue(undefined);
    targets = new ScrobbleTargets(
      endpoints as never,
      { submit: lbSubmit } as never,
      { sessionKey } as never,
    );
  });

  it.each([
    ["listenbrainz", LISTENBRAINZ_SUBMIT_BATCH],
    ["listenbrainz_custom", LISTENBRAINZ_SUBMIT_BATCH],
    ["lastfm", AUDIOSCROBBLER_SCROBBLE_BATCH],
    ["librefm", AUDIOSCROBBLER_SCROBBLE_BATCH],
    ["lastfm_custom", AUDIOSCROBBLER_SCROBBLE_BATCH],
  ])("batchSize(%s) = %i", (provider, size) => {
    expect(targets.batchSize(provider)).toBe(size);
  });

  it("does nothing for an empty batch", async () => {
    await targets.submit(conn(), []);
    expect(scrobble).not.toHaveBeenCalled();
    expect(lbSubmit).not.toHaveBeenCalled();
  });

  it("submits a single ListenBrainz listen as single", async () => {
    const c = conn({ provider: "listenbrainz" });
    await targets.submit(c, [listen()]);
    expect(endpoints.listenbrainz).toHaveBeenCalledWith(c);
    expect(lbSubmit).toHaveBeenCalledWith(lbEndpoint, "single", [listen()]);
  });

  it("submits multiple ListenBrainz listens as import", async () => {
    const batch = [listen(1), listen(2)];
    await targets.submit(conn({ provider: "listenbrainz_custom" }), batch);
    expect(lbSubmit).toHaveBeenCalledWith(lbEndpoint, "import", batch);
  });

  it("raises an auth-failed error when the ListenBrainz endpoint is missing", async () => {
    endpoints.listenbrainz.mockReturnValue(null);
    const err = await targets
      .submit(conn({ provider: "listenbrainz_custom" }), [listen()])
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ScrobbleForwardError);
    expect((err as ScrobbleForwardError).authFailed).toBe(true);
    expect(lbSubmit).not.toHaveBeenCalled();
  });

  it("scrobbles to audioscrobbler providers with the session key", async () => {
    const c = conn({ provider: "librefm" });
    const batch = [listen(1), listen(2)];
    await targets.submit(c, batch);
    expect(sessionKey).toHaveBeenCalledWith(c);
    expect(scrobble).toHaveBeenCalledWith("session-key", batch);
  });

  it("returns the audioscrobbler retry indices and none for ListenBrainz", async () => {
    scrobble.mockResolvedValue([1]);
    await expect(targets.submit(conn({ provider: "librefm" }), [listen(1), listen(2)])).resolves.toEqual([1]);
    await expect(targets.submit(conn({ provider: "listenbrainz" }), [listen()])).resolves.toEqual([]);
  });

  it("raises an auth-failed error when audioscrobbler credentials are missing", async () => {
    endpoints.audioscrobbler.mockReturnValue(null);
    const err = await targets
      .submit(conn({ provider: "lastfm_custom" }), [listen()])
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ScrobbleForwardError);
    expect((err as ScrobbleForwardError).authFailed).toBe(true);
  });

  it.each([
    [9, true],
    [4, true],
    [11, false],
  ])("maps LastFmApiError code %i to authFailed=%s", async (code, authFailed) => {
    scrobble.mockRejectedValue(new LastFmApiError(code, "nope"));
    const err = await targets.submit(conn(), [listen()]).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ScrobbleForwardError);
    expect((err as ScrobbleForwardError).authFailed).toBe(authFailed);
    expect((err as Error).message).toBe("nope");
  });

  it("rethrows non-Last.fm errors unchanged", async () => {
    const boom = new Error("network");
    scrobble.mockRejectedValue(boom);
    await expect(targets.submit(conn(), [listen()])).rejects.toBe(boom);
  });

  it("rejects unsupported providers as non-auth failures", async () => {
    const err = await targets
      .submit(conn({ provider: "spotify" }), [listen()])
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ScrobbleForwardError);
    expect((err as ScrobbleForwardError).authFailed).toBe(false);
    expect(scrobble).not.toHaveBeenCalled();
  });

  describe("nowPlaying", () => {
    it("submits playing_now to ListenBrainz", async () => {
      await targets.nowPlaying(conn({ provider: "listenbrainz" }), listen());
      expect(lbSubmit).toHaveBeenCalledWith(lbEndpoint, "playing_now", [listen()]);
    });

    it("throws auth-failed when the ListenBrainz endpoint is missing", async () => {
      endpoints.listenbrainz.mockReturnValue(null);
      const err = await targets
        .nowPlaying(conn({ provider: "listenbrainz_custom" }), listen())
        .catch((e: unknown) => e);
      expect((err as ScrobbleForwardError).authFailed).toBe(true);
    });

    it("updates now playing on audioscrobbler providers", async () => {
      await targets.nowPlaying(conn(), listen());
      expect(updateNowPlaying).toHaveBeenCalledWith("session-key", listen());
    });

    it("maps Last.fm auth errors", async () => {
      updateNowPlaying.mockRejectedValue(new LastFmApiError(9, "Invalid session key"));
      const err = await targets.nowPlaying(conn(), listen()).catch((e: unknown) => e);
      expect((err as ScrobbleForwardError).authFailed).toBe(true);
    });
  });
});
