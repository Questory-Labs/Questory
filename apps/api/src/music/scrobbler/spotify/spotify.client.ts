import { Injectable } from "@nestjs/common";
import { providerFetch } from "../../../lib/qhttp-outbound";
import { SCROBBLER_HTTP_TIMEOUT_MS, SPOTIFY_RECENT_LIMIT } from "../scrobbler.constants";

const TOKEN_URL = "https://accounts.spotify.com/api/token";
const API_URL = "https://api.spotify.com/v1";

export type SpotifyTokens = {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: Date;
};

export type SpotifyPlay = {
  played_at?: string;
  track?: {
    id?: string | null;
    name?: string;
    duration_ms?: number;
    external_ids?: { isrc?: string };
    artists?: { name?: string }[];
    album?: { name?: string };
  } | null;
};

export class SpotifyApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | null = null,
  ) {
    super(`Spotify request failed (HTTP ${status}${code ? `, ${code}` : ""})`);
    this.name = "SpotifyApiError";
  }
}

async function errorCode(res: Response): Promise<string | null> {
  try {
    const body = (await res.json()) as { error?: unknown };
    return typeof body.error === "string" && /^[a-z_]{1,40}$/.test(body.error) ? body.error : null;
  } catch {
    return null;
  }
}

@Injectable()
export class SpotifyClient {
  exchangeCode(input: {
    clientId: string;
    code: string;
    verifier: string;
    redirectUri: string;
  }): Promise<SpotifyTokens> {
    return this.token({
      grant_type: "authorization_code",
      client_id: input.clientId,
      code: input.code,
      code_verifier: input.verifier,
      redirect_uri: input.redirectUri,
    });
  }

  refresh(clientId: string, refreshToken: string): Promise<SpotifyTokens> {
    return this.token({
      grant_type: "refresh_token",
      client_id: clientId,
      refresh_token: refreshToken,
    });
  }

  async me(accessToken: string): Promise<{ id: string; displayName: string }> {
    const body = await this.get<{ id?: string; display_name?: string | null }>(
      new URL(`${API_URL}/me`),
      accessToken,
    );
    if (!body.id) throw new Error("Spotify did not return a user id");
    return { id: body.id, displayName: body.display_name?.trim() || body.id };
  }

  async recentlyPlayed(accessToken: string, after?: number): Promise<SpotifyPlay[]> {
    const url = new URL(`${API_URL}/me/player/recently-played`);
    url.searchParams.set("limit", String(SPOTIFY_RECENT_LIMIT));
    if (after !== undefined) url.searchParams.set("after", String(after));
    const body = await this.get<{ items?: SpotifyPlay[] }>(url, accessToken);
    if (!Array.isArray(body.items)) throw new Error("Spotify returned an unexpected response");
    return body.items;
  }

  private async get<T>(url: URL, accessToken: string): Promise<T> {
    const res = await providerFetch(
      url,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(SCROBBLER_HTTP_TIMEOUT_MS),
      },
      { retries: 0 },
    );
    if (!res.ok) throw new SpotifyApiError(res.status);
    return (await res.json()) as T;
  }

  private async token(params: Record<string, string>): Promise<SpotifyTokens> {
    const res = await providerFetch(
      TOKEN_URL,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(params).toString(),
        signal: AbortSignal.timeout(SCROBBLER_HTTP_TIMEOUT_MS),
      },
      { retries: 0 },
    );
    if (!res.ok) throw new SpotifyApiError(res.status, await errorCode(res));
    const body = (await res.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
    };
    if (!body.access_token) throw new Error("Spotify did not return an access token");
    const seconds = Number(body.expires_in);
    return {
      accessToken: body.access_token,
      refreshToken: body.refresh_token || null,
      expiresAt: new Date(Date.now() + (Number.isFinite(seconds) ? seconds : 0) * 1000),
    };
  }
}
