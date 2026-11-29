import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ListenBrainzRemoteError } from "../../src/music/scrobbler/listenbrainz-remote/listenbrainz-remote.client";
import {
  CustomListenBrainzSource,
  ListenBrainzRemoteSource,
} from "../../src/music/scrobbler/listenbrainz-remote/listenbrainz-remote.source";
import {
  LISTENBRAINZ_MAX_RPS,
  LISTENBRAINZ_POLL_INTERVAL_MS,
  QUESTORY_FORWARD_CLIENT,
  SCROBBLER_CATCHUP_LOOKBACK_MS,
} from "../../src/music/scrobbler/scrobbler.constants";
import type { SourceConn } from "../../src/music/scrobbler/scrobbler.types";

const NOW = new Date("2026-11-07T00:00:00Z");
const ENDPOINT = { baseUrl: "https://api.listenbrainz.org", token: "tok", guarded: false };

function conn(overrides: Partial<SourceConn> = {}): SourceConn {
  return {
    id: "c1",
    userId: "u1",
    provider: "listenbrainz",
    externalUserId: "rj",
    accessToken: "tok",
    refreshToken: null,
    expiresAt: null,
    syncCursor: null,
    lastSyncedAt: null,
    lastError: null,
    ...overrides,
  };
}

function listen(ts: number, name = "T", client?: string) {
  return {
    listened_at: ts,
    track_metadata: {
      artist_name: "A",
      track_name: name,
      additional_info: client ? { submission_client: client } : {},
    },
  };
}

describe("ListenBrainz remote sources", () => {
  const getListens = vi.fn();
  const getPlayingNow = vi.fn();
  const listenbrainz = vi.fn();
  let source: ListenBrainzRemoteSource;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    getListens.mockReset();
    getPlayingNow.mockReset();
    listenbrainz.mockReset();
    listenbrainz.mockReturnValue(ENDPOINT);
    getListens.mockResolvedValue([]);
    getPlayingNow.mockResolvedValue(null);
    source = new ListenBrainzRemoteSource(
      { getListens, getPlayingNow } as never,
      { listenbrainz } as never,
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("exposes ids, rate settings, and configuration", async () => {
    const custom = new CustomListenBrainzSource(
      { getListens, getPlayingNow } as never,
      { listenbrainz } as never,
    );
    expect(source.id).toBe("listenbrainz");
    expect(custom.id).toBe("listenbrainz_custom");
    expect(source.pollIntervalMs).toBe(LISTENBRAINZ_POLL_INTERVAL_MS);
    expect(source.maxRps).toBe(LISTENBRAINZ_MAX_RPS);
    expect(source.isConfigured()).toBe(true);
    expect(custom.isConfigured()).toBe(true);
    const c = conn();
    await expect(source.ensureSession(c)).resolves.toBe(c);
  });

  it("reports a missing username without calling the server", async () => {
    const result = await source.poll(conn({ externalUserId: null }));
    expect(result).toEqual({ observations: [], error: "missing ListenBrainz username" });
    expect(listenbrainz).not.toHaveBeenCalled();
  });

  it("flags authFailed when the endpoint cannot be resolved", async () => {
    listenbrainz.mockReturnValue(null);
    const result = await source.poll(conn());
    expect(result).toEqual({
      observations: [],
      authFailed: true,
      error: "missing ListenBrainz endpoint",
    });
    expect(getListens).not.toHaveBeenCalled();
  });

  it("uses now minus the lookback window when there is no cursor", async () => {
    const minTs = Math.floor((NOW.getTime() - SCROBBLER_CATCHUP_LOOKBACK_MS) / 1000);
    const result = await source.poll(conn());
    expect(getListens).toHaveBeenCalledWith(ENDPOINT, "rj", minTs);
    expect(getPlayingNow).toHaveBeenCalledWith(ENDPOINT, "rj");
    expect(result).toEqual({ observations: [], nextCursor: String(minTs) });
  });

  it.each(["abc", "0", "-5"])("falls back to lookback for unusable cursor %s", async (cursor) => {
    const minTs = Math.floor((NOW.getTime() - SCROBBLER_CATCHUP_LOOKBACK_MS) / 1000);
    await source.poll(conn({ syncCursor: cursor }));
    expect(getListens).toHaveBeenCalledWith(ENDPOINT, "rj", minTs);
  });

  it("uses the cursor as min_ts and maps newer listens", async () => {
    getListens.mockResolvedValue([listen(1500, "B"), listen(1200, "A"), listen(1000, "Old")]);
    const result = await source.poll(conn({ syncCursor: "1000" }));
    expect(getListens).toHaveBeenCalledWith(ENDPOINT, "rj", 1000);
    expect(result.nextCursor).toBe("1500");
    expect(result.observations.map((o) => o.meta.trackName)).toEqual(["B", "A"]);
    const first = result.observations[0];
    expect(first.kind).toBe("listen");
    expect(first.meta.listenedAt).toEqual(new Date(1500 * 1000));
    expect(first.meta.musicService).toBe("listenbrainz");
    expect(first.meta.submissionClient).toBe("questory_listenbrainz");
  });

  it("flags Questory-marked listens for the echo check instead of dropping them", async () => {
    getListens.mockResolvedValue([
      listen(2000, "Mine", QUESTORY_FORWARD_CLIENT),
      listen(1500, "Theirs"),
    ]);
    const result = await source.poll(conn({ syncCursor: "1000" }));
    expect(result.observations.map((o) => [o.meta.trackName, "forwardedMarker" in o])).toEqual([
      ["Mine", true],
      ["Theirs", false],
    ]);
    expect(result.nextCursor).toBe("2000");
  });

  it("refetches a larger page when a full page is one incomplete second", async () => {
    const small = Array.from({ length: 100 }, (_, i) => listen(1001, `T${i}`));
    const big = Array.from({ length: 150 }, (_, i) => listen(1001, `T${i}`));
    getListens.mockResolvedValueOnce(small).mockResolvedValueOnce(big);
    const result = await source.poll(conn({ syncCursor: "1000" }));
    expect(getListens).toHaveBeenLastCalledWith(ENDPOINT, "rj", 1000, 1000);
    expect(result.observations).toHaveLength(150);
    expect(result.nextCursor).toBe("1001");
    expect(result.error).toBeUndefined();
  });

  it("holds the cursor and reports an error when even the largest page is one second", async () => {
    const page = (n: number) => Array.from({ length: n }, (_, i) => listen(1001, `T${i}`));
    getListens.mockResolvedValueOnce(page(100)).mockResolvedValueOnce(page(1000));
    const result = await source.poll(conn({ syncCursor: "1000" }));
    expect(result.nextCursor).toBe("1000");
    expect(result.error).toMatch(/same-second/);
  });

  it("ignores listens whose timestamp is not a valid date", async () => {
    getListens.mockResolvedValue([listen(1e20), listen(1100)]);
    const result = await source.poll(conn({ syncCursor: "1000" }));
    expect(result.observations).toHaveLength(1);
    expect(result.nextCursor).toBe("1100");
  });

  it("re-reads the newest second after a full page so same-timestamp listens are not skipped", async () => {
    const page = Array.from({ length: 100 }, (_, i) => listen(2000 - Math.floor(i / 2), `T${i}`));
    getListens.mockResolvedValue(page);
    const result = await source.poll(conn({ syncCursor: "1000" }));
    expect(result.nextCursor).toBe("1999");
  });

  it("advances the cursor normally when the page is full of one timestamp", async () => {
    getListens.mockResolvedValue(Array.from({ length: 100 }, (_, i) => listen(1001, `T${i}`)));
    const result = await source.poll(conn({ syncCursor: "1000" }));
    expect(result.nextCursor).toBe("1001");
  });

  it("ignores listens with non-numeric timestamps", async () => {
    getListens.mockResolvedValue([{ ...listen(0), listened_at: undefined }, listen(1100)]);
    const result = await source.poll(conn({ syncCursor: "1000" }));
    expect(result.observations).toHaveLength(1);
    expect(result.nextCursor).toBe("1100");
  });

  it("emits a playing_now observation", async () => {
    getPlayingNow.mockResolvedValue({
      playing_now: true,
      track_metadata: { artist_name: "A", track_name: "Now" },
    });
    const result = await source.poll(conn({ syncCursor: "1000" }));
    expect(result.observations).toEqual([
      expect.objectContaining({
        kind: "playing_now",
        meta: expect.objectContaining({ trackName: "Now", listenType: "playing_now" }),
      }),
    ]);
  });

  it("drops a forwarded playing_now", async () => {
    getPlayingNow.mockResolvedValue({
      playing_now: true,
      track_metadata: {
        artist_name: "A",
        track_name: "Now",
        additional_info: { submission_client: QUESTORY_FORWARD_CLIENT },
      },
    });
    const result = await source.poll(conn({ syncCursor: "1000" }));
    expect(result.observations).toEqual([]);
  });

  it("tags custom instance listens with its provider", async () => {
    const custom = new CustomListenBrainzSource(
      { getListens, getPlayingNow } as never,
      { listenbrainz } as never,
    );
    getListens.mockResolvedValue([listen(1100)]);
    const result = await custom.poll(
      conn({ provider: "listenbrainz_custom", syncCursor: "1000" }),
    );
    expect(result.observations[0].meta.musicService).toBe("listenbrainz_custom");
    expect(result.observations[0].meta.submissionClient).toBe("questory_listenbrainz_custom");
  });

  it.each([401, 403])("returns authFailed for remote %s", async (status) => {
    getListens.mockRejectedValue(new ListenBrainzRemoteError("denied", status));
    const result = await source.poll(conn());
    expect(result).toEqual({ observations: [], authFailed: true, error: "denied" });
  });

  it("rethrows non-auth remote errors", async () => {
    getListens.mockRejectedValue(new ListenBrainzRemoteError("boom", 500));
    await expect(source.poll(conn())).rejects.toThrow("boom");
  });

  it("rethrows unexpected listen errors", async () => {
    getListens.mockRejectedValue(new Error("network"));
    await expect(source.poll(conn())).rejects.toThrow("network");
  });

  it("keeps listens and flags playing-now unknown when only the now-playing read fails", async () => {
    getListens.mockResolvedValue([listen(1100)]);
    getPlayingNow.mockRejectedValue(new Error("network"));
    const result = await source.poll(conn({ syncCursor: "1000" }));
    expect(result.observations).toHaveLength(1);
    expect(result.playingNowUnknown).toBe(true);
    expect(result.nextCursor).toBe("1100");
  });
});
