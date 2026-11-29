import { BadRequestException } from "@nestjs/common";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OutboundTargetError } from "../../src/lib/outbound-url-guard";
import { decryptSecret, encryptSecret } from "../../src/lib/secret-crypto";
import { AudioscrobblerAuth } from "../../src/music/scrobbler/audioscrobbler/audioscrobbler.auth";
import { AudioscrobblerClient } from "../../src/music/scrobbler/audioscrobbler/audioscrobbler.client";
import {
  LIBREFM_AUTH_URL,
  SCROBBLER_AUTH_TOKEN_TTL_SECONDS,
  scrobblerAuthCacheKey,
  scrobblerPendingCacheKey,
} from "../../src/music/scrobbler/scrobbler.constants";

const CB_BASE = "https://api.example.com/v1/music/scrobbler/callback";
const CUSTOM = {
  mode: "import" as const,
  apiUrl: "https://scrobble.example.com/2.0/",
  apiKey: "ck",
  apiSecret: "cs",
};

describe("AudioscrobblerAuth", () => {
  const store = new Map<string, unknown>();
  const cache = {
    setJson: vi.fn(async (key: string, value: unknown) => {
      store.set(key, value);
    }),
    getJson: vi.fn(async (key: string) => store.get(key) ?? null),
    del: vi.fn(async (key: string) => {
      store.delete(key);
    }),
  };
  const libre = { apiKey: "lk", getToken: vi.fn(), getSession: vi.fn() };
  const upsert = vi.fn();
  const pollNow = vi.fn();
  let auth: AudioscrobblerAuth;

  beforeEach(() => {
    vi.stubEnv("SESSION_SECRET", "test-session-secret-32chars!!");
    vi.stubEnv("MUSIC_CREDS_KEY", "");
    vi.stubEnv("LIBREFM_API_KEY", "lk");
    vi.stubEnv("LIBREFM_API_SECRET", "ls");
    vi.stubEnv("SCROBBLER_CALLBACK_BASE_URL", `${CB_BASE}/`);
    store.clear();
    for (const fn of [cache.setJson, cache.getJson, cache.del]) fn.mockClear();
    libre.getToken.mockReset();
    libre.getSession.mockReset();
    upsert.mockReset();
    upsert.mockResolvedValue({});
    pollNow.mockReset();
    pollNow.mockResolvedValue(undefined);
    auth = new AudioscrobblerAuth(
      libre as never,
      { upsert } as never,
      cache as never,
      { pollNow } as never,
    );
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  function pendingFor(provider: string, token: string) {
    const raw = store.get(scrobblerAuthCacheKey(provider, token)) as string;
    return JSON.parse(decryptSecret(raw));
  }

  describe("authorizeUrl", () => {
    it("rejects libre.fm when it is not configured", async () => {
      vi.stubEnv("LIBREFM_API_KEY", "");
      await expect(
        auth.authorizeUrl("u1", "librefm", { mode: "import" }),
      ).rejects.toThrow(BadRequestException);
      expect(libre.getToken).not.toHaveBeenCalled();
    });

    it("builds the libre.fm auth URL and stores encrypted pending state", async () => {
      libre.getToken.mockResolvedValue({ token: "tok" });
      const url = new URL(await auth.authorizeUrl("u1", "librefm", { mode: "both" }));
      expect(url.origin + url.pathname).toBe(LIBREFM_AUTH_URL);
      expect(url.searchParams.get("api_key")).toBe("lk");
      expect(url.searchParams.get("token")).toBe("tok");
      expect(url.searchParams.get("cb")).toBe(`${CB_BASE}/librefm`);
      const raw = store.get(scrobblerAuthCacheKey("librefm", "tok")) as string;
      expect(raw.startsWith("enc:v1:")).toBe(true);
      expect(pendingFor("librefm", "tok")).toEqual({ userId: "u1", mode: "both" });
      expect(store.get(scrobblerPendingCacheKey("librefm", "u1"))).toBe("tok");
      expect(cache.setJson).toHaveBeenCalledWith(
        scrobblerPendingCacheKey("librefm", "u1"),
        "tok",
        SCROBBLER_AUTH_TOKEN_TTL_SECONDS,
      );
    });

    it("rejects custom Last.fm without a callback base", async () => {
      vi.stubEnv("SCROBBLER_CALLBACK_BASE_URL", "");
      await expect(auth.authorizeUrl("u1", "lastfm_custom", CUSTOM)).rejects.toThrow(
        "SCROBBLER_CALLBACK_BASE_URL must be set",
      );
    });

    it.each(["apiUrl", "apiKey", "apiSecret"] as const)(
      "requires %s for custom Last.fm",
      async (field) => {
        const body = { ...CUSTOM, [field]: undefined };
        await expect(auth.authorizeUrl("u1", "lastfm_custom", body)).rejects.toThrow(
          "apiUrl, apiKey, and apiSecret are required",
        );
      },
    );

    it("defaults the custom auth URL to <origin>/api/auth/", async () => {
      const getToken = vi
        .spyOn(AudioscrobblerClient.prototype, "getToken")
        .mockResolvedValue({ token: "ctok" });
      const url = new URL(await auth.authorizeUrl("u1", "lastfm_custom", CUSTOM));
      expect(getToken).toHaveBeenCalled();
      expect(url.origin + url.pathname).toBe("https://scrobble.example.com/api/auth/");
      expect(url.searchParams.get("api_key")).toBe("ck");
      expect(url.searchParams.get("cb")).toBe(`${CB_BASE}/lastfm_custom`);
      expect(pendingFor("lastfm_custom", "ctok")).toEqual({
        userId: "u1",
        mode: "import",
        apiUrl: CUSTOM.apiUrl,
        authUrl: "https://scrobble.example.com/api/auth/",
        credentials: { apiKey: "ck", apiSecret: "cs" },
      });
      const raw = store.get(scrobblerAuthCacheKey("lastfm_custom", "ctok")) as string;
      expect(raw.startsWith("enc:v1:")).toBe(true);
    });

    it("honours an explicit custom auth URL", async () => {
      vi.spyOn(AudioscrobblerClient.prototype, "getToken").mockResolvedValue({ token: "t" });
      const url = new URL(
        await auth.authorizeUrl("u1", "lastfm_custom", {
          ...CUSTOM,
          authUrl: "https://auth.example.com/login",
        }),
      );
      expect(url.origin + url.pathname).toBe("https://auth.example.com/login");
    });

    it("maps outbound guard rejections to a 400", async () => {
      vi.spyOn(AudioscrobblerClient.prototype, "getToken").mockRejectedValue(
        new OutboundTargetError("private"),
      );
      await expect(auth.authorizeUrl("u1", "lastfm_custom", CUSTOM)).rejects.toThrow(
        new BadRequestException("Scrobbler URL is not allowed"),
      );
      expect(cache.setJson).not.toHaveBeenCalled();
    });

    it("maps other token failures to an unreachable 400", async () => {
      libre.getToken.mockRejectedValue(new Error("ECONNRESET"));
      await expect(auth.authorizeUrl("u1", "librefm", { mode: "import" })).rejects.toThrow(
        "Could not reach the scrobbler server",
      );
    });

    it("rejects an empty token", async () => {
      libre.getToken.mockResolvedValue({ token: "" });
      await expect(auth.authorizeUrl("u1", "librefm", { mode: "import" })).rejects.toThrow(
        "Scrobbler did not return a token",
      );
    });
  });

  describe("complete", () => {
    function seed(provider: string, token: string, pending: Record<string, unknown>) {
      store.set(scrobblerAuthCacheKey(provider, token), encryptSecret(JSON.stringify(pending)));
      store.set(scrobblerPendingCacheKey(provider, pending.userId as string), token);
    }

    it("rejects a token with no pending state", async () => {
      await expect(auth.complete("librefm", "nope")).rejects.toThrow("invalid_state");
      expect(upsert).not.toHaveBeenCalled();
    });

    it("rejects undecryptable or malformed pending state", async () => {
      store.set(scrobblerAuthCacheKey("librefm", "a"), "enc:v1:bad");
      await expect(auth.complete("librefm", "a")).rejects.toThrow("invalid_state");
      store.set(scrobblerAuthCacheKey("librefm", "b"), encryptSecret(JSON.stringify({})));
      await expect(auth.complete("librefm", "b")).rejects.toThrow("invalid_state");
    });

    it("rejects custom pending state missing credentials", async () => {
      seed("lastfm_custom", "t", { userId: "u1", mode: "import" });
      await expect(auth.complete("lastfm_custom", "t")).rejects.toThrow("invalid_state");
    });

    it("upserts libre.fm, clears cache keys, and polls", async () => {
      seed("librefm", "tok", { userId: "u1", mode: "import" });
      libre.getSession.mockResolvedValue({ session: { key: "sk", name: "rj" } });
      await expect(auth.complete("librefm", "tok")).resolves.toEqual({ userId: "u1" });
      expect(libre.getSession).toHaveBeenCalledWith("tok");
      expect(upsert).toHaveBeenCalledWith({
        userId: "u1",
        provider: "librefm",
        accessToken: "sk",
        externalUserId: "rj",
        mode: "import",
        baseUrl: null,
        authUrl: null,
        credentials: null,
      });
      expect(cache.del).toHaveBeenCalledWith(scrobblerAuthCacheKey("librefm", "tok"));
      expect(cache.del).toHaveBeenCalledWith(scrobblerPendingCacheKey("librefm", "u1"));
      expect(store.size).toBe(0);
      expect(pollNow).toHaveBeenCalledWith("u1", "librefm");
    });

    it("upserts custom Last.fm with instance details", async () => {
      seed("lastfm_custom", "tok", {
        userId: "u1",
        mode: "both",
        apiUrl: CUSTOM.apiUrl,
        authUrl: "https://scrobble.example.com/api/auth/",
        credentials: { apiKey: "ck", apiSecret: "cs" },
      });
      vi.spyOn(AudioscrobblerClient.prototype, "getSession").mockResolvedValue({
        session: { key: "sk", name: "rj" },
      } as never);
      await auth.complete("lastfm_custom", "tok");
      expect(upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          provider: "lastfm_custom",
          mode: "both",
          baseUrl: CUSTOM.apiUrl,
          authUrl: "https://scrobble.example.com/api/auth/",
          credentials: { apiKey: "ck", apiSecret: "cs" },
        }),
      );
      expect(pollNow).toHaveBeenCalledWith("u1", "lastfm_custom");
    });

    it("skips the catch-up poll in forward mode", async () => {
      seed("librefm", "tok", { userId: "u1", mode: "forward" });
      libre.getSession.mockResolvedValue({ session: { key: "sk", name: "rj" } });
      await auth.complete("librefm", "tok");
      expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ mode: "forward" }));
      expect(pollNow).not.toHaveBeenCalled();
    });

    it("defaults an invalid stored mode to import", async () => {
      seed("librefm", "tok", { userId: "u1", mode: "sync" });
      libre.getSession.mockResolvedValue({ session: { key: "sk", name: "rj" } });
      await auth.complete("librefm", "tok");
      expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ mode: "import" }));
      expect(pollNow).toHaveBeenCalled();
    });

    it("fails when the session exchange returns no key", async () => {
      seed("librefm", "tok", { userId: "u1", mode: "import" });
      libre.getSession.mockResolvedValue({ session: { name: "rj" } });
      await expect(auth.complete("librefm", "tok")).rejects.toThrow(
        "Scrobbler session exchange failed",
      );
      expect(store.has(scrobblerAuthCacheKey("librefm", "tok"))).toBe(true);
    });

    it("swallows catch-up failures", async () => {
      seed("librefm", "tok", { userId: "u1", mode: "import" });
      libre.getSession.mockResolvedValue({ session: { key: "sk", name: "rj" } });
      pollNow.mockRejectedValue(new Error("later"));
      await expect(auth.complete("librefm", "tok")).resolves.toEqual({ userId: "u1" });
    });
  });

  describe("finishPending", () => {
    it("does nothing without a pending token", async () => {
      await auth.finishPending("u1", "librefm");
      expect(libre.getSession).not.toHaveBeenCalled();
    });

    it("completes a granted pending session", async () => {
      store.set(
        scrobblerAuthCacheKey("librefm", "tok"),
        encryptSecret(JSON.stringify({ userId: "u1", mode: "import" })),
      );
      store.set(scrobblerPendingCacheKey("librefm", "u1"), "tok");
      libre.getSession.mockResolvedValue({ session: { key: "sk", name: "rj" } });
      await auth.finishPending("u1", "librefm");
      expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ userId: "u1" }));
    });

    it("swallows not-yet-granted errors", async () => {
      store.set(
        scrobblerAuthCacheKey("librefm", "tok"),
        encryptSecret(JSON.stringify({ userId: "u1", mode: "import" })),
      );
      store.set(scrobblerPendingCacheKey("librefm", "u1"), "tok");
      libre.getSession.mockRejectedValue(new Error("not authorized"));
      await expect(auth.finishPending("u1", "librefm")).resolves.toBeUndefined();
      expect(upsert).not.toHaveBeenCalled();
    });
  });
});
