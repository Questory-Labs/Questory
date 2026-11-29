import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LastFmAuth } from "../../src/music/scrobbler/lastfm/lastfm.auth";
import {
  SCROBBLER_AUTH_TOKEN_TTL_SECONDS,
  lastFmAuthCacheKey,
  lastFmPendingCacheKey,
  lastFmModeCacheKey,
} from "../../src/music/scrobbler/scrobbler.constants";

const MODE_KEY = lastFmModeCacheKey("tok");

describe("LastFmAuth mode handling", () => {
  const getToken = vi.fn();
  const getSession = vi.fn();
  const upsert = vi.fn();
  const setJson = vi.fn();
  const getJson = vi.fn();
  const del = vi.fn();
  const pollNow = vi.fn();
  let auth: LastFmAuth;

  beforeEach(() => {
    vi.stubEnv("LASTFM_API_KEY", "key");
    vi.stubEnv("LASTFM_API_SECRET", "secret");
    vi.stubEnv("LASTFM_REDIRECT_URI", "http://localhost:4000/v1/music/scrobbler/lastfm/callback");
    for (const fn of [getToken, getSession, upsert, setJson, getJson, del, pollNow]) {
      fn.mockReset();
    }
    pollNow.mockResolvedValue(undefined);
    upsert.mockResolvedValue({});
    getSession.mockResolvedValue({ session: { key: "sk", name: "rj" } });
    auth = new LastFmAuth(
      { getToken, getSession } as never,
      { upsert } as never,
      { setJson, getJson, del } as never,
      { pollNow } as never,
    );
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("stores the requested mode alongside the auth token", async () => {
    getToken.mockResolvedValue({ token: "tok" });
    await auth.authorizeUrl("u1", "forward");
    expect(setJson).toHaveBeenCalledWith(
      lastFmAuthCacheKey("tok"),
      "u1",
      SCROBBLER_AUTH_TOKEN_TTL_SECONDS,
    );
    expect(setJson).toHaveBeenCalledWith(
      lastFmPendingCacheKey("u1"),
      "tok",
      SCROBBLER_AUTH_TOKEN_TTL_SECONDS,
    );
    expect(setJson).toHaveBeenCalledWith(MODE_KEY, "forward", SCROBBLER_AUTH_TOKEN_TTL_SECONDS);
  });

  it("clears a leftover mode instead of storing one when none is given", async () => {
    getToken.mockResolvedValue({ token: "tok" });
    await auth.authorizeUrl("u1");
    expect(setJson).not.toHaveBeenCalledWith(MODE_KEY, expect.anything(), expect.anything());
    expect(del).toHaveBeenCalledWith(MODE_KEY);
  });

  it("keeps the mode of an earlier pending token when a second flow starts", async () => {
    getToken.mockResolvedValueOnce({ token: "tok" }).mockResolvedValueOnce({ token: "tok2" });
    await auth.authorizeUrl("u1", "forward");
    await auth.authorizeUrl("u1");
    expect(setJson).toHaveBeenCalledWith(MODE_KEY, "forward", SCROBBLER_AUTH_TOKEN_TTL_SECONDS);
    expect(del).toHaveBeenCalledWith(lastFmModeCacheKey("tok2"));
    expect(del).not.toHaveBeenCalledWith(MODE_KEY);
  });

  it("refuses to authorize when Last.fm is not configured", async () => {
    vi.stubEnv("LASTFM_API_KEY", "");
    await expect(auth.authorizeUrl("u1", "import")).rejects.toThrow("must be set");
    expect(getToken).not.toHaveBeenCalled();
  });

  it("rejects an empty token from Last.fm", async () => {
    getToken.mockResolvedValue({ token: "" });
    await expect(auth.authorizeUrl("u1", "import")).rejects.toThrow(
      "Last.fm did not return a token",
    );
    expect(setJson).not.toHaveBeenCalled();
  });

  it("applies the cached mode, clears it, and skips polling for forward", async () => {
    getJson.mockImplementation(async (key: string) => (key === MODE_KEY ? "forward" : null));
    await auth.complete("tok", "u1");
    expect(upsert).toHaveBeenCalledWith({
      userId: "u1",
      provider: "lastfm",
      accessToken: "sk",
      externalUserId: "rj",
      mode: "forward",
    });
    expect(del).toHaveBeenCalledWith(lastFmAuthCacheKey("tok"));
    expect(del).toHaveBeenCalledWith(lastFmPendingCacheKey("u1"));
    expect(del).toHaveBeenCalledWith(MODE_KEY);
    expect(pollNow).not.toHaveBeenCalled();
  });

  it("polls for both mode", async () => {
    getJson.mockImplementation(async (key: string) => (key === MODE_KEY ? "both" : null));
    await auth.complete("tok", "u1");
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ mode: "both" }));
    expect(pollNow).toHaveBeenCalledWith("u1", "lastfm");
  });

  it.each([null, "sync", 42])(
    "falls back to the import default for cached mode %s",
    async (cached) => {
      getJson.mockImplementation(async (key: string) => (key === MODE_KEY ? cached : null));
      await auth.complete("tok", "u1");
      expect(upsert.mock.calls[0][0]).not.toHaveProperty("mode");
      expect(del).toHaveBeenCalledWith(MODE_KEY);
      expect(pollNow).toHaveBeenCalledWith("u1", "lastfm");
    },
  );

  it("fails without touching the cache when the session exchange is empty", async () => {
    getSession.mockResolvedValue({ session: {} });
    await expect(auth.complete("tok", "u1")).rejects.toThrow("Last.fm session exchange failed");
    expect(upsert).not.toHaveBeenCalled();
    expect(del).not.toHaveBeenCalled();
  });

  it("refuses to complete when Last.fm is not configured", async () => {
    vi.stubEnv("LASTFM_REDIRECT_URI", "");
    await expect(auth.complete("tok", "u1")).rejects.toThrow("must be set");
    expect(getSession).not.toHaveBeenCalled();
  });

  it("swallows catch-up failures", async () => {
    getJson.mockResolvedValue(null);
    pollNow.mockRejectedValue(new Error("later"));
    await expect(auth.complete("tok", "u1")).resolves.toEqual({
      ok: true,
      userId: "u1",
      username: "rj",
    });
  });

  it("finishPending uses the pending token and its cached mode", async () => {
    getJson.mockImplementation(async (key: string) => {
      if (key === lastFmPendingCacheKey("u1")) return "tok";
      if (key === MODE_KEY) return "forward";
      return null;
    });
    await auth.finishPending("u1");
    expect(getSession).toHaveBeenCalledWith("tok");
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ mode: "forward" }));
    expect(pollNow).not.toHaveBeenCalled();
  });

  it("finishPending swallows not-yet-granted errors", async () => {
    getJson.mockImplementation(async (key: string) =>
      key === lastFmPendingCacheKey("u1") ? "tok" : null,
    );
    getSession.mockRejectedValue(new Error("unauthorized token"));
    await expect(auth.finishPending("u1")).resolves.toBeUndefined();
    expect(upsert).not.toHaveBeenCalled();
  });
});
