import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decryptSecret, encryptSecret } from "../../src/music/scrobbler/scrobbler-crypto";
import type { SourceConn } from "../../src/music/scrobbler/scrobbler.types";
import { SpotifyAuth } from "../../src/music/scrobbler/spotify/spotify.auth";
import { SpotifyApiError, SpotifyClient } from "../../src/music/scrobbler/spotify/spotify.client";
import { SpotifySource } from "../../src/music/scrobbler/spotify/spotify.source";

const providerFetch = vi.hoisted(() => vi.fn());
vi.mock("../../src/lib/qhttp-outbound", () => ({ providerFetch }));

const CLIENT_ID = "0123456789abcdef".repeat(2);
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function conn(overrides: Partial<SourceConn> = {}): SourceConn {
  return {
    id: "c1",
    userId: "u1",
    provider: "spotify",
    externalUserId: "sp",
    accessToken: encryptSecret("access"),
    refreshToken: encryptSecret("refresh"),
    expiresAt: new Date(Date.now() + 3_600_000),
    syncCursor: null,
    lastSyncedAt: null,
    lastError: null,
    credentials: encryptSecret(JSON.stringify({ clientId: CLIENT_ID, displayName: "Me" })),
    ...overrides,
  };
}

const play = (playedAt: string, name = "Song") => ({
  played_at: playedAt,
  track: {
    id: "tid",
    name,
    duration_ms: 200_000,
    artists: [{ name: "Artist" }, { name: "Guest" }],
    album: { name: "Album" },
  },
});

beforeEach(() => {
  providerFetch.mockReset();
  vi.stubEnv("SCROBBLER_CALLBACK_BASE_URL", "http://localhost:4000/cb");
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe("SpotifySource", () => {
  const byId = vi.fn();
  const updateTokens = vi.fn(async (c: SourceConn) => ({ ...c, accessToken: "renewed" }));
  const source = new SpotifySource(new SpotifyClient(), {
    byId,
    updateTokens,
    sessionKey: () => "access",
  } as never);

  beforeEach(() => {
    byId.mockReset();
    updateTokens.mockClear();
  });

  it("uses the stored session while it is valid", async () => {
    const current = conn();
    byId.mockResolvedValue(current);
    await expect(source.ensureSession(conn())).resolves.toBe(current);
    expect(providerFetch).not.toHaveBeenCalled();
  });

  it("renews an expiring session with the user's Client ID and no secret", async () => {
    byId.mockResolvedValue(conn({ expiresAt: new Date(Date.now() + 1000) }));
    providerFetch.mockResolvedValue(json({ access_token: "a2", expires_in: 3600 }));
    await expect(source.ensureSession(conn())).resolves.toMatchObject({ accessToken: "renewed" });
    const [, init, opts] = providerFetch.mock.calls[0];
    expect(Object.fromEntries(new URLSearchParams(init.body))).toEqual({
      grant_type: "refresh_token",
      client_id: CLIENT_ID,
      refresh_token: "refresh",
    });
    expect(opts).toEqual({ retries: 0 });
    expect(updateTokens.mock.calls[0][1]).toMatchObject({ accessToken: "a2", refreshToken: null });
  });

  it("expires the connection only when Spotify rejects the grant", async () => {
    const expired = conn({ expiresAt: null });
    byId.mockResolvedValue(expired);
    providerFetch.mockResolvedValueOnce(json({ error: "invalid_grant" }, 400));
    await expect(source.ensureSession(expired)).rejects.toMatchObject({
      name: "ScrobblerSessionError",
      accessToken: expired.accessToken,
    });
    providerFetch.mockResolvedValueOnce(json({}, 503));
    await expect(source.ensureSession(expired)).rejects.toBeInstanceOf(SpotifyApiError);
  });

  it("maps new plays and advances the cursor", async () => {
    const seen = "2026-12-01T10:00:00.500Z";
    const fresh = "2026-12-01T10:05:00.750Z";
    providerFetch.mockResolvedValue(
      json({ items: [play(fresh), play(seen), { played_at: fresh, track: null }] }),
    );
    const cursor = String(Date.parse(seen));
    const result = await source.poll(conn({ syncCursor: cursor }));
    const url = providerFetch.mock.calls[0][0] as URL;
    expect(url.searchParams.get("after")).toBe(cursor);
    expect(result.nextCursor).toBe(String(Date.parse(fresh)));
    expect(result.playingNowUnknown).toBe(true);
    expect(result.observations).toHaveLength(1);
    expect(result.observations[0].meta).toMatchObject({
      artistName: "Artist",
      trackName: "Song",
      releaseName: "Album",
      durationMs: 200_000,
      spotifyId: "tid",
      submissionClient: "questory_spotify",
      listenedAt: new Date("2026-12-01T10:05:00.000Z"),
    });
  });

  it("leaves the cursor unset when there is no history", async () => {
    providerFetch.mockResolvedValue(json({ items: [] }));
    const result = await source.poll(conn());
    expect(result).toMatchObject({ observations: [], nextCursor: null });
    expect((providerFetch.mock.calls[0][0] as URL).searchParams.has("after")).toBe(false);
  });

  it("separates expired sessions, refused access and outages", async () => {
    providerFetch.mockResolvedValueOnce(json({}, 401));
    await expect(source.poll(conn())).resolves.toMatchObject({ authFailed: true });
    providerFetch.mockResolvedValueOnce(json({}, 403));
    const refused = await source.poll(conn());
    expect(refused.authFailed).toBeUndefined();
    expect(refused.error).toContain("Premium");
    providerFetch.mockResolvedValueOnce(json({}, 429));
    await expect(source.poll(conn())).rejects.toThrow("HTTP 429");
  });
});

describe("SpotifyAuth", () => {
  const store = new Map<string, unknown>();
  const cache = {
    getJson: async (key: string) => store.get(key) ?? null,
    setJson: async (key: string, value: unknown) => void store.set(key, value),
    del: async (key: string) => void store.delete(key),
  };
  const upsert = vi.fn();
  const get = vi.fn();
  const pollNow = vi.fn();
  const auth = new SpotifyAuth(
    new SpotifyClient(),
    { upsert, get } as never,
    cache as never,
    { pollNow } as never,
  );

  beforeEach(() => {
    store.clear();
    upsert.mockReset();
    get.mockReset().mockResolvedValue(null);
    pollNow.mockReset().mockResolvedValue(undefined);
  });

  it("completes a PKCE login once and stores the user's Client ID", async () => {
    const url = new URL(await auth.authorizeUrl("u1", CLIENT_ID));
    const params = url.searchParams;
    expect(url.origin + url.pathname).toBe("https://accounts.spotify.com/authorize");
    expect(params.get("redirect_uri")).toBe("http://127.0.0.1:4000/cb/spotify");
    expect(params.get("scope")).toBe("user-read-recently-played");
    const state = params.get("state") as string;
    const [[, saved]] = [...store.entries()];
    const { verifier } = JSON.parse(decryptSecret(saved as string));
    expect(url.href).not.toContain(verifier);
    expect(params.get("code_challenge")).toBe(
      createHash("sha256").update(verifier).digest("base64url"),
    );

    providerFetch
      .mockResolvedValueOnce(json({ access_token: "a", refresh_token: "r", expires_in: 3600 }))
      .mockResolvedValueOnce(json({ id: "sp", display_name: "Me" }));
    await auth.complete(state, "code");
    expect(new URLSearchParams(providerFetch.mock.calls[0][1].body).get("code_verifier")).toBe(
      verifier,
    );
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "u1",
        provider: "spotify",
        refreshToken: "r",
        externalUserId: "sp",
        credentials: { clientId: CLIENT_ID, displayName: "Me" },
      }),
    );
    expect(pollNow).toHaveBeenCalledWith("u1", "spotify");
    await expect(auth.complete(state, "code")).rejects.toThrow("invalid_state");
  });

  it("reuses the saved Client ID when reconnecting", async () => {
    await expect(auth.authorizeUrl("u1")).rejects.toThrow("Client ID is required");
    get.mockResolvedValue(conn());
    const url = new URL(await auth.authorizeUrl("u1"));
    expect(url.searchParams.get("client_id")).toBe(CLIENT_ID);
  });

  it("needs the callback base URL", async () => {
    vi.stubEnv("SCROBBLER_CALLBACK_BASE_URL", "");
    await expect(auth.authorizeUrl("u1", CLIENT_ID)).rejects.toThrow("SCROBBLER_CALLBACK_BASE_URL");
  });
});
