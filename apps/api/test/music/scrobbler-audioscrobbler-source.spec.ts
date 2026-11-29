import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LastFmApiError } from "../../src/music/scrobbler/audioscrobbler/audioscrobbler.client";
import {
  CustomLastFmSource,
  LibreFmSource,
} from "../../src/music/scrobbler/audioscrobbler/audioscrobbler.sources";
import {
  LASTFM_CATCHUP_LOOKBACK_MS,
  LASTFM_CATCHUP_MAX_TRACKS,
  LASTFM_MAX_RPS,
  LASTFM_POLL_INTERVAL_MS,
  LASTFM_RECENT_LIMIT,
} from "../../src/music/scrobbler/scrobbler.constants";
import type { SourceConn } from "../../src/music/scrobbler/scrobbler.types";

const NOW = new Date("2026-11-07T00:00:00Z");
const NOW_S = Math.floor(NOW.getTime() / 1000);

function conn(overrides: Partial<SourceConn> = {}): SourceConn {
  return {
    id: "c1",
    userId: "u1",
    provider: "librefm",
    externalUserId: "rj",
    accessToken: "enc:sk",
    refreshToken: null,
    expiresAt: null,
    syncCursor: "1000",
    lastSyncedAt: null,
    lastError: null,
    ...overrides,
  };
}

function played(uts: number, name = "T") {
  return { name, artist: { name: "A" }, date: { uts: String(uts) } };
}

describe("Audioscrobbler sources", () => {
  const getRecentTracks = vi.fn();
  const audioscrobbler = vi.fn();
  const sessionKey = vi.fn();
  let libre: LibreFmSource;
  let custom: CustomLastFmSource;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    getRecentTracks.mockReset();
    getRecentTracks.mockResolvedValue([]);
    audioscrobbler.mockReset();
    audioscrobbler.mockReturnValue({ getRecentTracks });
    sessionKey.mockReset();
    sessionKey.mockReturnValue("sk");
    libre = new LibreFmSource({ audioscrobbler } as never, { sessionKey } as never);
    custom = new CustomLastFmSource({ audioscrobbler } as never, { sessionKey } as never);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("exposes ids, labels, and rate settings", async () => {
    expect(libre.id).toBe("librefm");
    expect(custom.id).toBe("lastfm_custom");
    expect(libre.label).toBe("Libre.fm");
    expect(custom.label).toBe("Custom Last.fm-compatible");
    expect(libre.pollIntervalMs).toBe(LASTFM_POLL_INTERVAL_MS);
    expect(libre.maxRps).toBe(LASTFM_MAX_RPS);
    const c = conn();
    await expect(libre.ensureSession(c)).resolves.toBe(c);
  });

  it("libre.fm is configured only with key, secret, and callback base", () => {
    vi.stubEnv("LIBREFM_API_KEY", "k");
    vi.stubEnv("LIBREFM_API_SECRET", "s");
    vi.stubEnv("SCROBBLER_CALLBACK_BASE_URL", "");
    expect(libre.isConfigured()).toBe(false);
    vi.stubEnv("SCROBBLER_CALLBACK_BASE_URL", "https://api.example.com/cb");
    expect(libre.isConfigured()).toBe(true);
    vi.stubEnv("LIBREFM_API_SECRET", " ");
    expect(libre.isConfigured()).toBe(false);
  });

  it("custom Last.fm is configured by the callback base alone", () => {
    vi.stubEnv("SCROBBLER_CALLBACK_BASE_URL", "");
    expect(custom.isConfigured()).toBe(false);
    vi.stubEnv("SCROBBLER_CALLBACK_BASE_URL", "https://api.example.com/cb");
    expect(custom.isConfigured()).toBe(true);
  });

  it("reports a missing username with the provider label", async () => {
    const result = await custom.poll(conn({ provider: "lastfm_custom", externalUserId: null }));
    expect(result).toEqual({
      observations: [],
      error: "missing Custom Last.fm-compatible username",
    });
    expect(audioscrobbler).not.toHaveBeenCalled();
  });

  it("flags authFailed when no client can be built", async () => {
    audioscrobbler.mockReturnValue(null);
    const result = await custom.poll(conn({ provider: "lastfm_custom" }));
    expect(result).toEqual({
      observations: [],
      authFailed: true,
      error: "missing scrobbler credentials",
    });
    expect(sessionKey).not.toHaveBeenCalled();
  });

  it("passes the connection to the endpoint resolver", async () => {
    const c = conn();
    await libre.poll(c);
    expect(audioscrobbler).toHaveBeenCalledWith(c);
    expect(sessionKey).toHaveBeenCalledWith(c);
  });

  it("catches up from the lookback window when no cursor exists", async () => {
    await libre.poll(conn({ syncCursor: null }));
    expect(getRecentTracks).toHaveBeenCalledWith({
      user: "rj",
      from: String(Math.floor((NOW.getTime() - LASTFM_CATCHUP_LOOKBACK_MS) / 1000)),
      limit: LASTFM_CATCHUP_MAX_TRACKS,
      sk: "sk",
    });
  });

  it("polls incrementally from the cursor", async () => {
    await libre.poll(conn());
    expect(getRecentTracks).toHaveBeenCalledWith({
      user: "rj",
      from: "1000",
      limit: LASTFM_RECENT_LIMIT,
      sk: "sk",
    });
  });

  it("tags listens with the provider and advances the cursor", async () => {
    getRecentTracks.mockResolvedValue([played(1500, "B"), played(1200, "A"), played(900, "Old")]);
    const result = await libre.poll(conn());
    expect(result.nextCursor).toBe("1500");
    expect(result.observations.map((o) => o.meta.trackName)).toEqual(["B", "A"]);
    for (const o of result.observations) {
      expect(o.meta.musicService).toBe("librefm");
      expect(o.meta.submissionClient).toBe("questory_librefm");
    }
  });

  it("tags custom listens with lastfm_custom", async () => {
    getRecentTracks.mockResolvedValue([played(1100)]);
    const result = await custom.poll(conn({ provider: "lastfm_custom" }));
    expect(result.observations[0].meta.submissionClient).toBe("questory_lastfm_custom");
  });

  it("maps now playing and keeps the cursor", async () => {
    getRecentTracks.mockResolvedValue([
      { name: "Now", artist: { name: "A" }, "@attr": { nowplaying: "true" } },
    ]);
    const result = await libre.poll(conn());
    expect(result.observations).toEqual([
      expect.objectContaining({ kind: "playing_now" }),
    ]);
    expect(result.nextCursor).toBe("1000");
  });

  it("uses the current time as cursor on an empty first sync", async () => {
    const result = await libre.poll(conn({ syncCursor: null }));
    expect(result).toEqual({ observations: [], nextCursor: String(NOW_S) });
  });

  it.each([4, 9])("returns authFailed for API error %s", async (code) => {
    getRecentTracks.mockRejectedValue(new LastFmApiError(code, "bad session"));
    const result = await libre.poll(conn());
    expect(result).toEqual({ observations: [], authFailed: true, error: "bad session" });
  });

  it("rethrows other API errors", async () => {
    getRecentTracks.mockRejectedValue(new LastFmApiError(29, "rate limited"));
    await expect(libre.poll(conn())).rejects.toThrow("rate limited");
  });
});
