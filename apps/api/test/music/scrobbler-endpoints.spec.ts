import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { providerFetch, fetchPublicUrl } = vi.hoisted(() => ({
  providerFetch: vi.fn(),
  fetchPublicUrl: vi.fn(),
}));
vi.mock("../../src/lib/qhttp-outbound", () => ({ providerFetch }));
vi.mock("../../src/lib/outbound-url-guard", () => ({ fetchPublicUrl }));

import { encryptSecret } from "../../src/lib/secret-crypto";
import { AudioscrobblerClient } from "../../src/music/scrobbler/audioscrobbler/audioscrobbler.client";
import { LastFmClient } from "../../src/music/scrobbler/lastfm/lastfm.client";
import {
  customAudioscrobblerClient,
  decodeCustomCredentials,
  LibreFmClient,
  ScrobblerEndpoints,
} from "../../src/music/scrobbler/scrobbler-endpoints";
import type { SourceConn } from "../../src/music/scrobbler/scrobbler.types";

function conn(overrides: Partial<SourceConn>): SourceConn {
  return {
    id: "c1",
    userId: "u1",
    provider: "lastfm",
    externalUserId: "rj",
    accessToken: encryptSecret("tok-1"),
    refreshToken: null,
    expiresAt: null,
    syncCursor: null,
    lastSyncedAt: null,
    lastError: null,
    ...overrides,
  };
}

const creds = () => encryptSecret(JSON.stringify({ apiKey: "ck", apiSecret: "cs" }));

describe("scrobbler endpoints", () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    vi.stubEnv("SESSION_SECRET", "test-session-secret-32chars!!");
    providerFetch.mockReset();
    fetchPublicUrl.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe("decodeCustomCredentials", () => {
    it("decodes encrypted credentials", () => {
      expect(decodeCustomCredentials(creds())).toEqual({ apiKey: "ck", apiSecret: "cs" });
    });

    it("drops unknown fields", () => {
      const raw = encryptSecret(JSON.stringify({ apiKey: "a", apiSecret: "b", extra: 1 }));
      expect(decodeCustomCredentials(raw)).toEqual({ apiKey: "a", apiSecret: "b" });
    });

    it("returns null for empty input", () => {
      expect(decodeCustomCredentials(null)).toBeNull();
      expect(decodeCustomCredentials(undefined)).toBeNull();
      expect(decodeCustomCredentials("")).toBeNull();
    });

    it("returns null for invalid JSON", () => {
      expect(decodeCustomCredentials(encryptSecret("not json"))).toBeNull();
    });

    it("returns null for missing or non-string fields", () => {
      expect(decodeCustomCredentials(encryptSecret(JSON.stringify({ apiKey: "a" })))).toBeNull();
      expect(
        decodeCustomCredentials(encryptSecret(JSON.stringify({ apiKey: "a", apiSecret: 2 }))),
      ).toBeNull();
      expect(decodeCustomCredentials(encryptSecret("null"))).toBeNull();
    });

    it("returns null for a corrupted ciphertext", () => {
      expect(decodeCustomCredentials("enc:v1:garbage")).toBeNull();
    });
  });

  describe("ScrobblerEndpoints.audioscrobbler", () => {
    const lastfm = { id: "lastfm" } as never as LastFmClient;
    const librefm = { id: "librefm" } as never as LibreFmClient;
    const endpoints = new ScrobblerEndpoints(lastfm, librefm);

    it("returns the shared Last.fm client", () => {
      expect(endpoints.audioscrobbler(conn({ provider: "lastfm" }))).toBe(lastfm);
    });

    it("returns the shared Libre.fm client", () => {
      expect(endpoints.audioscrobbler(conn({ provider: "librefm" }))).toBe(librefm);
    });

    it("builds a guarded client for lastfm_custom", async () => {
      const client = endpoints.audioscrobbler(
        conn({ provider: "lastfm_custom", baseUrl: "https://self.example/2.0/", credentials: creds() }),
      );
      expect(client).toBeInstanceOf(AudioscrobblerClient);
      expect(client!.apiKey).toBe("ck");
      fetchPublicUrl.mockResolvedValue(new Response("{}"));
      await client!.call("user.getInfo");
      expect(providerFetch).not.toHaveBeenCalled();
      expect(fetchPublicUrl.mock.calls[0][0]).toMatch(/^https:\/\/self\.example\/2\.0\/\?/);
    });

    it("returns null for lastfm_custom without credentials or baseUrl", () => {
      expect(
        endpoints.audioscrobbler(conn({ provider: "lastfm_custom", baseUrl: "https://s.example/" })),
      ).toBeNull();
      expect(
        endpoints.audioscrobbler(conn({ provider: "lastfm_custom", credentials: creds() })),
      ).toBeNull();
      expect(
        endpoints.audioscrobbler(
          conn({ provider: "lastfm_custom", baseUrl: "https://s.example/", credentials: "bad" }),
        ),
      ).toBeNull();
    });

    it("returns null for non-audioscrobbler providers", () => {
      expect(endpoints.audioscrobbler(conn({ provider: "listenbrainz" }))).toBeNull();
    });
  });

  describe("ScrobblerEndpoints.listenbrainz", () => {
    const endpoints = new ScrobblerEndpoints({} as never, {} as never);

    it("uses the default API unguarded for listenbrainz", () => {
      expect(endpoints.listenbrainz(conn({ provider: "listenbrainz" }))).toEqual({
        baseUrl: "https://api.listenbrainz.org",
        token: "tok-1",
        guarded: false,
      });
    });

    it("ignores baseUrl for the default listenbrainz provider", () => {
      expect(
        endpoints.listenbrainz(conn({ provider: "listenbrainz", baseUrl: "https://x.example" }))
          ?.baseUrl,
      ).toBe("https://api.listenbrainz.org");
    });

    it("uses the custom base guarded for listenbrainz_custom", () => {
      expect(
        endpoints.listenbrainz(
          conn({ provider: "listenbrainz_custom", baseUrl: "https://self.example/apis/listenbrainz" }),
        ),
      ).toEqual({
        baseUrl: "https://self.example/apis/listenbrainz",
        token: "tok-1",
        guarded: true,
      });
    });

    it("returns null when the stored token cannot be decrypted", () => {
      expect(
        endpoints.listenbrainz(conn({ provider: "listenbrainz", accessToken: "enc:v1:garbage" })),
      ).toBeNull();
      expect(
        endpoints.listenbrainz(
          conn({ provider: "listenbrainz_custom", baseUrl: "https://lb.example", accessToken: "enc:v1:garbage" }),
        ),
      ).toBeNull();
    });

    it("returns null for listenbrainz_custom without baseUrl", () => {
      expect(endpoints.listenbrainz(conn({ provider: "listenbrainz_custom" }))).toBeNull();
      expect(
        endpoints.listenbrainz(conn({ provider: "listenbrainz_custom", baseUrl: null })),
      ).toBeNull();
    });

    it("returns null for other providers", () => {
      expect(endpoints.listenbrainz(conn({ provider: "lastfm" }))).toBeNull();
    });
  });

  describe("clients", () => {
    it("LibreFmClient reads env lazily and targets libre.fm unguarded", async () => {
      vi.stubEnv("LIBREFM_API_KEY", " lk ");
      vi.stubEnv("LIBREFM_API_SECRET", "ls");
      const client = new LibreFmClient();
      expect(client.apiKey).toBe("lk");
      providerFetch.mockResolvedValue(new Response("{}"));
      await client.call("m");
      expect((providerFetch.mock.calls[0][0] as URL).origin).toBe("https://libre.fm");
      expect(fetchPublicUrl).not.toHaveBeenCalled();
    });

    it("customAudioscrobblerClient uses the given apiUrl and credentials", () => {
      const client = customAudioscrobblerClient("https://s.example/2.0/", {
        apiKey: "k",
        apiSecret: "s",
      });
      expect(client.apiKey).toBe("k");
    });
  });
});
