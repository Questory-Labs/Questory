import { beforeEach, describe, expect, it, vi } from "vitest";
import { ScrobblerConnections } from "../../src/music/scrobbler/scrobbler.connections";

const START = Date.parse("2026-12-01T10:00:00Z");
const at = (seconds: number) => new Date(START + seconds * 1000);

const stored = (id: string, seconds: number, title = "Song", durationMs: number | null = 200_000) => ({
  id,
  listenedAt: at(seconds),
  track: { title, recordingMbid: null, durationMs, artist: { name: "Artist" } },
});
const incoming = (seconds: number, trackName = "Song", durationMs: number | null = 200_000) => ({
  listenedAt: at(seconds),
  artistName: "artist",
  trackName,
  durationMs,
});

describe("crossSourceDuplicates", () => {
  const findMany = vi.fn();
  const connections = new ScrobblerConnections({ listen: { findMany } } as never, {} as never);
  const check = async (provider: string, rows: unknown[], listens: ReturnType<typeof incoming>[]) => {
    findMany.mockResolvedValue(rows);
    return [...(await connections.crossSourceDuplicates("u1", provider, listens))].sort();
  };

  beforeEach(() => {
    findMany.mockReset();
  });

  it("matches a Spotify end time to a scrobble start time", async () => {
    await expect(check("spotify", [stored("a", 0)], [incoming(200)])).resolves.toEqual([0]);
  });

  it("matches in the other direction when Spotify arrived first", async () => {
    await expect(
      check("lastfm", [stored("a", 200)], [incoming(0, "Song", null)]),
    ).resolves.toEqual([0]);
  });

  it("keeps other tracks and plays outside the track length", async () => {
    await expect(
      check("spotify", [stored("a", 0)], [incoming(200, "Other"), incoming(400)]),
    ).resolves.toEqual([]);
    await expect(check("lastfm", [stored("a", 0)], [incoming(200)])).resolves.toEqual([]);
  });

  it("matches each stored play once when a track repeats", async () => {
    await expect(
      check("spotify", [stored("a", 0), stored("b", 200)], [incoming(400), incoming(200)]),
    ).resolves.toEqual([0, 1]);
    await expect(
      check("spotify", [stored("a", 0)], [incoming(200), incoming(300)]),
    ).resolves.toEqual([0]);
  });

  it("compares only against the other slot and splits large batches", async () => {
    await check("spotify", [], Array.from({ length: 101 }, (_, i) => incoming(i)));
    expect(findMany).toHaveBeenCalledTimes(2);
    expect(findMany.mock.calls[0][0].where.submissionClient.in).toContain("questory_lastfm");
    expect(findMany.mock.calls[0][0].where.submissionClient.in).not.toContain("questory_spotify");
    await check("lastfm", [], [incoming(0)]);
    expect(findMany.mock.calls[2][0].where.submissionClient.in).toEqual(["questory_spotify"]);
  });
});
