import { beforeEach, describe, expect, it, vi } from "vitest";

const { providerFetch, fetchPublicUrl } = vi.hoisted(() => ({
  providerFetch: vi.fn(),
  fetchPublicUrl: vi.fn(),
}));
vi.mock("../../src/lib/qhttp-outbound", () => ({ providerFetch }));
vi.mock("../../src/lib/outbound-url-guard", () => ({ fetchPublicUrl }));

import {
  AudioscrobblerClient,
  LastFmApiError,
  signLastFmParams,
  type AudioscrobblerEndpoint,
} from "../../src/music/scrobbler/audioscrobbler/audioscrobbler.client";

const endpoint: AudioscrobblerEndpoint = {
  apiUrl: "https://scrobbler.example/2.0/",
  apiKey: "key-1",
  apiSecret: "secret-1",
  guarded: false,
  label: "Custom",
};

function respond(body: unknown, status = 200, fn = providerFetch) {
  fn.mockImplementation(
    async () =>
      new Response(typeof body === "string" ? body : JSON.stringify(body), { status }),
  );
}

function sentBody(): URLSearchParams {
  return new URLSearchParams(providerFetch.mock.calls[0][1].body as string);
}

function withoutFormatAndSig(params: URLSearchParams): Record<string, string> {
  const out = Object.fromEntries(params.entries());
  delete out.format;
  delete out.api_sig;
  return out;
}

const listen = {
  artistName: "Artist",
  trackName: "Track",
  releaseName: "Album",
  listenedAt: 1_700_000_000,
  durationMs: 210_400,
  recordingMbid: "rec-1",
};

describe("AudioscrobblerClient", () => {
  let client: AudioscrobblerClient;

  beforeEach(() => {
    vi.unstubAllEnvs();
    providerFetch.mockReset();
    fetchPublicUrl.mockReset();
    client = new AudioscrobblerClient(() => endpoint);
  });

  describe("scrobble", () => {
    it("posts an indexed, signed form body to the custom apiUrl", async () => {
      respond({ scrobbles: {} });
      await client.scrobble("sk-1", [
        listen,
        { artistName: "B", trackName: "T2", listenedAt: 1_700_000_100 },
      ]);
      expect(providerFetch).toHaveBeenCalledTimes(1);
      const [url, init] = providerFetch.mock.calls[0];
      expect((url as URL).toString()).toBe("https://scrobbler.example/2.0/");
      expect((url as URL).search).toBe("");
      expect(init.method).toBe("POST");
      expect(init.headers["Content-Type"]).toBe("application/x-www-form-urlencoded");
      const body = sentBody();
      expect(body.get("method")).toBe("track.scrobble");
      expect(body.get("api_key")).toBe("key-1");
      expect(body.get("sk")).toBe("sk-1");
      expect(body.get("format")).toBe("json");
      expect(body.get("artist[0]")).toBe("Artist");
      expect(body.get("track[0]")).toBe("Track");
      expect(body.get("album[0]")).toBe("Album");
      expect(body.get("duration[0]")).toBe("210");
      expect(body.get("mbid[0]")).toBe("rec-1");
      expect(body.get("timestamp[0]")).toBe("1700000000");
      expect(body.get("artist[1]")).toBe("B");
      expect(body.get("timestamp[1]")).toBe("1700000100");
      expect(body.has("album[1]")).toBe(false);
      expect(body.has("duration[1]")).toBe(false);
      expect(body.get("api_sig")).toBe(signLastFmParams(withoutFormatAndSig(body), "secret-1"));
      expect(init.body).not.toContain("secret-1");
    });

    it("does not call the API for an empty list", async () => {
      await client.scrobble("sk-1", []);
      expect(providerFetch).not.toHaveBeenCalled();
    });

    it("returns indices the provider ignored for the daily limit", async () => {
      respond({
        scrobbles: {
          scrobble: [
            { ignoredMessage: { code: "0" } },
            { ignoredMessage: { code: "5" } },
            { ignoredMessage: { code: "1" } },
          ],
        },
      });
      await expect(client.scrobble("sk", [listen, listen, listen])).resolves.toEqual([1]);
    });

    it("handles a single scrobble object response", async () => {
      respond({ scrobbles: { scrobble: { ignoredMessage: { code: "5" } } } });
      await expect(client.scrobble("sk", [listen])).resolves.toEqual([0]);
      respond({ scrobbles: { scrobble: { ignoredMessage: { code: "0" } } } });
      await expect(client.scrobble("sk", [listen])).resolves.toEqual([]);
    });
  });

  describe("updateNowPlaying", () => {
    it("posts unindexed track params with sk", async () => {
      respond({ nowplaying: {} });
      await client.updateNowPlaying("sk-1", listen);
      const body = sentBody();
      expect(body.get("method")).toBe("track.updateNowPlaying");
      expect(body.get("sk")).toBe("sk-1");
      expect(body.get("artist")).toBe("Artist");
      expect(body.get("track")).toBe("Track");
      expect(body.get("album")).toBe("Album");
      expect(body.get("duration")).toBe("210");
      expect(body.has("timestamp")).toBe(false);
      expect(body.get("api_sig")).toBe(signLastFmParams(withoutFormatAndSig(body), "secret-1"));
    });
  });

  describe("call", () => {
    it("sends GET params on the query string of the custom apiUrl", async () => {
      respond({ ok: true });
      await client.call("user.getInfo", { user: "rj" });
      const url = providerFetch.mock.calls[0][0] as URL;
      expect(url.origin + url.pathname).toBe("https://scrobbler.example/2.0/");
      expect(url.searchParams.get("user")).toBe("rj");
      expect(url.searchParams.get("api_sig")).toBe(
        signLastFmParams({ method: "user.getInfo", api_key: "key-1", user: "rj" }, "secret-1"),
      );
    });

    it("routes guarded endpoints through fetchPublicUrl", async () => {
      client = new AudioscrobblerClient(() => ({ ...endpoint, guarded: true }));
      respond({ ok: true }, 200, fetchPublicUrl);
      await client.scrobble("sk", [listen]);
      expect(providerFetch).not.toHaveBeenCalled();
      expect(fetchPublicUrl.mock.calls[0][0]).toBe("https://scrobbler.example/2.0/");
      expect(fetchPublicUrl.mock.calls[0][1].method).toBe("POST");
    });

    it.each([
      [9, true],
      [4, true],
      [14, false],
      [29, false],
      [11, false],
    ])("LastFmApiError code %i authFailed=%s", async (code, auth) => {
      respond({ error: code, message: "m" }, 403);
      const err = await client.scrobble("sk", [listen]).catch((e) => e);
      expect(err).toBeInstanceOf(LastFmApiError);
      expect(err.code).toBe(code);
      expect(err.authFailed).toBe(auth);
    });

    it("uses the label in the default error message", async () => {
      respond({ error: 8 });
      await expect(client.call("m")).rejects.toThrow("Custom error 8");
    });

    it("throws on invalid JSON with the label", async () => {
      respond("<html>", 502);
      await expect(client.call("m")).rejects.toThrow(/Custom m: invalid JSON \(502\)/);
    });

    it("throws on non-ok responses without an error body", async () => {
      respond({ fine: true }, 500);
      await expect(client.call("m")).rejects.toThrow(/HTTP 500/);
    });
  });

  it("reads the endpoint lazily", () => {
    let key = "a";
    const lazy = new AudioscrobblerClient(() => ({ ...endpoint, apiKey: key }));
    expect(lazy.apiKey).toBe("a");
    key = "b";
    expect(lazy.apiKey).toBe("b");
  });
});
