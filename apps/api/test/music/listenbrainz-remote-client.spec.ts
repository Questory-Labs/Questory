import { beforeEach, describe, expect, it, vi } from "vitest";

const { providerFetch, fetchPublicUrl } = vi.hoisted(() => ({
  providerFetch: vi.fn(),
  fetchPublicUrl: vi.fn(),
}));
vi.mock("../../src/lib/qhttp-outbound", () => ({ providerFetch }));
vi.mock("../../src/lib/outbound-url-guard", () => ({ fetchPublicUrl }));

import {
  ListenBrainzRemoteClient,
  ListenBrainzRemoteError,
  type ListenBrainzEndpoint,
} from "../../src/music/scrobbler/listenbrainz-remote/listenbrainz-remote.client";
import { ScrobbleForwardError } from "../../src/music/scrobbler/scrobbler.types";

const endpoint: ListenBrainzEndpoint = {
  baseUrl: "https://host.example/apis/listenbrainz",
  token: "tok-1",
  guarded: false,
};

function respond(body: unknown, status = 200, fn = providerFetch) {
  fn.mockImplementation(
    async () =>
      new Response(typeof body === "string" ? body : JSON.stringify(body), { status }),
  );
}

function sentUrl(): URL {
  return providerFetch.mock.calls[0][0] as URL;
}

function sentInit() {
  return providerFetch.mock.calls[0][1] as {
    method: string;
    headers: Record<string, string>;
    body?: string;
  };
}

const listen = {
  artistName: "Artist",
  trackName: "Track",
  releaseName: "Album",
  listenedAt: 1_700_000_000,
  durationMs: 210_000,
  recordingMbid: "rec-1",
  releaseMbid: "rel-1",
  artistMbids: ["art-1"],
};

describe("ListenBrainzRemoteClient", () => {
  let client: ListenBrainzRemoteClient;

  beforeEach(() => {
    vi.unstubAllEnvs();
    providerFetch.mockReset();
    fetchPublicUrl.mockReset();
    client = new ListenBrainzRemoteClient();
  });

  describe("validateToken", () => {
    it("returns the user name for a valid token", async () => {
      respond({ valid: true, user_name: "rj" });
      await expect(client.validateToken(endpoint)).resolves.toBe("rj");
      expect(sentUrl().toString()).toBe(
        "https://host.example/apis/listenbrainz/1/validate-token",
      );
      expect(sentInit().method).toBe("GET");
      expect(sentInit().headers.Authorization).toBe("Token tok-1");
      expect(sentInit().headers["Content-Type"]).toBeUndefined();
      expect(sentInit().body).toBeUndefined();
    });

    it("returns null for an invalid token", async () => {
      respond({ valid: false, user_name: "rj" });
      await expect(client.validateToken(endpoint)).resolves.toBeNull();
    });

    it("returns null when user_name is missing", async () => {
      respond({ valid: true });
      await expect(client.validateToken(endpoint)).resolves.toBeNull();
      respond({ valid: "true", user_name: "rj" });
      await expect(client.validateToken(endpoint)).resolves.toBeNull();
      respond({ valid: true, user_name: "   " });
      await expect(client.validateToken(endpoint)).resolves.toBeNull();
      respond({ valid: true, user_name: 42 });
      await expect(client.validateToken(endpoint)).resolves.toBeNull();
    });
  });

  describe("getListens", () => {
    it("sends min_ts and count and returns listens", async () => {
      const listens = [{ listened_at: 5, track_metadata: { track_name: "t" } }];
      respond({ payload: { listens } });
      await expect(client.getListens(endpoint, "r j", 123)).resolves.toEqual(listens);
      const url = sentUrl();
      expect(url.pathname).toBe("/apis/listenbrainz/1/user/r%20j/listens");
      expect(url.searchParams.get("min_ts")).toBe("123");
      expect(url.searchParams.get("count")).toBe("100");
    });

    it("joins against a base with a trailing slash", async () => {
      respond({ payload: { listens: [] } });
      await client.getListens({ ...endpoint, baseUrl: "https://host.example/apis/listenbrainz/" }, "u", 1);
      expect(sentUrl().pathname).toBe("/apis/listenbrainz/1/user/u/listens");
    });

    it("returns an empty array when listens are absent", async () => {
      respond({ payload: {} });
      await expect(client.getListens(endpoint, "u", 1)).resolves.toEqual([]);
    });
  });

  describe("getPlayingNow", () => {
    it("returns the first listen", async () => {
      respond({ payload: { listens: [{ playing_now: true }, { playing_now: false }] } });
      await expect(client.getPlayingNow(endpoint, "u")).resolves.toEqual({ playing_now: true });
      expect(sentUrl().pathname).toBe("/apis/listenbrainz/1/user/u/playing-now");
    });

    it("returns null when nothing is playing", async () => {
      respond({ payload: { listens: [] } });
      await expect(client.getPlayingNow(endpoint, "u")).resolves.toBeNull();
    });

    it("returns null for an empty body", async () => {
      respond("");
      await expect(client.getPlayingNow(endpoint, "u")).resolves.toBeNull();
    });
  });

  describe("submit", () => {
    it("posts a single listen with full metadata", async () => {
      respond({ status: "ok" });
      await client.submit(endpoint, "single", [listen]);
      expect(sentUrl().pathname).toBe("/apis/listenbrainz/1/submit-listens");
      const init = sentInit();
      expect(init.method).toBe("POST");
      expect(init.headers["Content-Type"]).toBe("application/json");
      expect(JSON.parse(init.body!)).toEqual({
        listen_type: "single",
        payload: [
          {
            listened_at: 1_700_000_000,
            track_metadata: {
              artist_name: "Artist",
              track_name: "Track",
              release_name: "Album",
              additional_info: {
                submission_client: "Questory",
                duration_ms: 210_000,
                recording_mbid: "rec-1",
                release_mbid: "rel-1",
                artist_mbids: ["art-1"],
              },
            },
          },
        ],
      });
    });

    it("posts an import batch and omits empty optional fields", async () => {
      respond({ status: "ok" });
      await client.submit(endpoint, "import", [
        listen,
        { artistName: "B", trackName: "T2", listenedAt: 2, durationMs: 0, artistMbids: [] },
      ]);
      const body = JSON.parse(sentInit().body!);
      expect(body.listen_type).toBe("import");
      expect(body.payload).toHaveLength(2);
      expect(body.payload[1]).toEqual({
        listened_at: 2,
        track_metadata: {
          artist_name: "B",
          track_name: "T2",
          additional_info: { submission_client: "Questory" },
        },
      });
    });

    it("omits listened_at for playing_now", async () => {
      respond({ status: "ok" });
      await client.submit(endpoint, "playing_now", [listen]);
      const body = JSON.parse(sentInit().body!);
      expect(body.listen_type).toBe("playing_now");
      expect(body.payload[0]).not.toHaveProperty("listened_at");
      expect(body.payload[0].track_metadata.additional_info.submission_client).toBe("Questory");
    });

    it("does not send a request for an empty list", async () => {
      await client.submit(endpoint, "import", []);
      expect(providerFetch).not.toHaveBeenCalled();
    });

    it.each([401, 403])("maps HTTP %i to an auth-failed forward error", async (status) => {
      respond({ error: "nope" }, status);
      const err = await client.submit(endpoint, "single", [listen]).catch((e) => e);
      expect(err).toBeInstanceOf(ScrobbleForwardError);
      expect(err.authFailed).toBe(true);
    });

    it("maps HTTP 500 to a non-auth forward error", async () => {
      respond("boom", 500);
      const err = await client.submit(endpoint, "single", [listen]).catch((e) => e);
      expect(err).toBeInstanceOf(ScrobbleForwardError);
      expect(err.authFailed).toBe(false);
      expect(err.message).toMatch(/HTTP 500/);
    });

    it("rethrows non-ListenBrainz errors unchanged", async () => {
      const boom = new Error("network down");
      providerFetch.mockRejectedValue(boom);
      await expect(client.submit(endpoint, "single", [listen])).rejects.toBe(boom);
    });
  });

  it("throws ListenBrainzRemoteError on invalid JSON", async () => {
    respond("not json");
    const err = await client.validateToken(endpoint).catch((e) => e);
    expect(err).toBeInstanceOf(ListenBrainzRemoteError);
    expect(err.message).toMatch(/invalid JSON/);
    expect(err.authFailed).toBe(false);
  });

  it("throws ListenBrainzRemoteError with status on HTTP errors", async () => {
    respond("", 401);
    const err = await client.validateToken(endpoint).catch((e) => e);
    expect(err).toBeInstanceOf(ListenBrainzRemoteError);
    expect(err.status).toBe(401);
    expect(err.authFailed).toBe(true);
  });

  it("routes guarded endpoints through fetchPublicUrl", async () => {
    respond({ valid: true, user_name: "rj" }, 200, fetchPublicUrl);
    await expect(client.validateToken({ ...endpoint, guarded: true })).resolves.toBe("rj");
    expect(providerFetch).not.toHaveBeenCalled();
    expect(fetchPublicUrl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchPublicUrl.mock.calls[0];
    expect(url).toBe("https://host.example/apis/listenbrainz/1/validate-token");
    expect(init.headers.Authorization).toBe("Token tok-1");
    expect(init.allowPrivate).toBe(false);
  });

  it("routes unguarded endpoints through providerFetch", async () => {
    respond({ valid: true, user_name: "rj" });
    await client.validateToken(endpoint);
    expect(fetchPublicUrl).not.toHaveBeenCalled();
    expect(providerFetch.mock.calls[0][2]).toEqual({ retries: 1 });
  });
});
