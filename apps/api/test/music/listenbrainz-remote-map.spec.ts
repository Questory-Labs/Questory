import { describe, expect, it } from "vitest";
import {
  isQuestoryForwarded,
  mapRemoteListen,
} from "../../src/music/scrobbler/listenbrainz-remote/listenbrainz-remote.map";

describe("isQuestoryForwarded", () => {
  it("detects the Questory submission client", () => {
    expect(
      isQuestoryForwarded({ track_metadata: { additional_info: { submission_client: "Questory" } } }),
    ).toBe(true);
  });

  it("ignores other clients and missing metadata", () => {
    expect(
      isQuestoryForwarded({ track_metadata: { additional_info: { submission_client: "Pano" } } }),
    ).toBe(false);
    expect(isQuestoryForwarded({ track_metadata: {} })).toBe(false);
    expect(isQuestoryForwarded({})).toBe(false);
  });
});

describe("mapRemoteListen", () => {
  it.each([
    [{ duration_ms: 3e9 }, null],
    [{ duration_ms: 0.4 }, null],
    [{ duration_ms: -5 }, null],
    [{ duration: 3e6 }, null],
    [{ duration_ms: 3e9, duration: 200 }, 200_000],
    [{ duration_ms: 2_147_483_647 }, 2_147_483_647],
  ])("validates rounded duration %o → %s", (info, expected) => {
    const out = mapRemoteListen(
      { listened_at: 1_700_000_000, track_metadata: { artist_name: "A", track_name: "T", additional_info: info } },
      "listen",
      "listenbrainz",
    );
    expect(out?.durationMs).toBe(expected);
  });

  it("rejects a listen whose timestamp is not a valid date", () => {
    expect(
      mapRemoteListen({ listened_at: 1e20, track_metadata: { artist_name: "A", track_name: "T" } }, "listen", "listenbrainz"),
    ).toBeNull();
  });

  const base = {
    listened_at: 1_700_000_000,
    track_metadata: {
      artist_name: " Artist ",
      track_name: "Track",
      release_name: "Album",
      additional_info: {
        recording_mbid: "rec-1",
        release_mbid: "rel-1",
        artist_mbids: ["a1", "", 3, "a2"],
        duration_ms: 200_400.6,
      },
    },
  };

  it("maps a listen with mbids and submission client", () => {
    expect(mapRemoteListen(base, "listen", "listenbrainz_custom")).toEqual({
      artistName: "Artist",
      trackName: "Track",
      releaseName: "Album",
      listenedAt: new Date(1_700_000_000_000),
      listenType: "single",
      recordingMbid: "rec-1",
      releaseMbid: "rel-1",
      artistMbids: ["a1", "a2"],
      durationMs: 200_401,
      musicService: "listenbrainz_custom",
      submissionClient: "questory_listenbrainz_custom",
    });
  });

  it("prefers duration_ms over duration", () => {
    const out = mapRemoteListen(
      { ...base, track_metadata: { ...base.track_metadata, additional_info: { duration_ms: 1000, duration: 99 } } },
      "listen",
      "listenbrainz",
    );
    expect(out?.durationMs).toBe(1000);
  });

  it("falls back to duration in seconds", () => {
    const out = mapRemoteListen(
      { ...base, track_metadata: { ...base.track_metadata, additional_info: { duration: 215.5 } } },
      "listen",
      "listenbrainz",
    );
    expect(out?.durationMs).toBe(215_500);
  });

  it("returns null duration and undefined mbids when absent", () => {
    const out = mapRemoteListen(
      { listened_at: 10, track_metadata: { artist_name: "A", track_name: "T" } },
      "listen",
      "listenbrainz",
    );
    expect(out).toMatchObject({
      durationMs: null,
      recordingMbid: null,
      releaseMbid: null,
      releaseName: null,
      artistMbids: undefined,
    });
  });

  it("returns null when track or artist name is missing or blank", () => {
    expect(
      mapRemoteListen({ listened_at: 1, track_metadata: { artist_name: "A" } }, "listen", "p"),
    ).toBeNull();
    expect(
      mapRemoteListen(
        { listened_at: 1, track_metadata: { artist_name: "  ", track_name: "T" } },
        "listen",
        "p",
      ),
    ).toBeNull();
    expect(mapRemoteListen({ listened_at: 1 }, "listen", "p")).toBeNull();
  });

  it("returns null for a listen without a valid timestamp", () => {
    expect(mapRemoteListen({ ...base, listened_at: undefined }, "listen", "p")).toBeNull();
    expect(mapRemoteListen({ ...base, listened_at: 0 }, "listen", "p")).toBeNull();
  });

  it("maps playing_now with the current time and no timestamp required", () => {
    const before = Date.now();
    const out = mapRemoteListen({ ...base, listened_at: undefined }, "playing_now", "listenbrainz");
    expect(out?.listenType).toBe("playing_now");
    expect(out!.listenedAt.getTime()).toBeGreaterThanOrEqual(before);
    expect(out?.submissionClient).toBe("questory_listenbrainz");
  });
});
