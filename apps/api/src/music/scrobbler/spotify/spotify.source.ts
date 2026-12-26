import { Injectable } from "@nestjs/common";
import { isSpotifyConfigured } from "../../lib/runtime-config";
import { decryptSecret } from "../scrobbler-crypto";
import { decodeSpotifyCredentials } from "../scrobbler-endpoints";
import { ScrobblerConnections } from "../scrobbler.connections";
import {
  SPOTIFY_MAX_RPS,
  SPOTIFY_POLL_INTERVAL_MS,
  SPOTIFY_REFRESH_MARGIN_MS,
} from "../scrobbler.constants";
import {
  ScrobblerSessionError,
  type ScrobbleObservation,
  type ScrobblePollResult,
  type ScrobbleSource,
  type SourceConn,
} from "../scrobbler.types";
import { SpotifyApiError, SpotifyClient, type SpotifyPlay } from "./spotify.client";
import { mapSpotifyPlay, playedAtMs } from "./spotify.map";

const FORBIDDEN_MESSAGE =
  "Spotify refused access. Check that the app owner has Premium and this account is added to the app.";

@Injectable()
export class SpotifySource implements ScrobbleSource {
  readonly id = "spotify" as const;
  readonly pollIntervalMs = SPOTIFY_POLL_INTERVAL_MS;
  readonly maxRps = SPOTIFY_MAX_RPS;

  constructor(
    private readonly client: SpotifyClient,
    private readonly connections: ScrobblerConnections,
  ) {}

  isConfigured() {
    return isSpotifyConfigured();
  }

  async ensureSession(cached: SourceConn): Promise<SourceConn> {
    const conn = await this.connections.byId(cached.id);
    if (!conn) throw new ScrobblerSessionError("Spotify connection was removed", cached.accessToken);
    if (conn.expiresAt && conn.expiresAt.getTime() > Date.now() + SPOTIFY_REFRESH_MARGIN_MS) {
      return conn;
    }
    const credentials = decodeSpotifyCredentials(conn.credentials);
    if (!credentials || !conn.refreshToken) {
      throw new ScrobblerSessionError("Missing Spotify credentials", conn.accessToken);
    }
    try {
      const tokens = await this.client.refresh(
        credentials.clientId,
        decryptSecret(conn.refreshToken),
      );
      return await this.connections.updateTokens(conn, tokens);
    } catch (err) {
      if (err instanceof SpotifyApiError && err.code === "invalid_grant") {
        throw new ScrobblerSessionError("Spotify session expired", conn.accessToken);
      }
      throw err;
    }
  }

  async poll(conn: SourceConn): Promise<ScrobblePollResult> {
    const cursor = Number(conn.syncCursor);
    const after = conn.syncCursor && Number.isFinite(cursor) ? cursor : undefined;
    let plays: SpotifyPlay[];
    try {
      plays = await this.client.recentlyPlayed(this.connections.sessionKey(conn), after);
    } catch (err) {
      if (err instanceof SpotifyApiError && err.status === 401) {
        return { observations: [], authFailed: true };
      }
      if (err instanceof SpotifyApiError && err.status === 403) {
        return { observations: [], playingNowUnknown: true, error: FORBIDDEN_MESSAGE };
      }
      throw err;
    }

    const observations: ScrobbleObservation[] = [];
    let latest = after ?? 0;
    for (const play of plays) {
      const at = playedAtMs(play);
      if (at == null || (after !== undefined && at <= after)) continue;
      latest = Math.max(latest, at);
      const meta = mapSpotifyPlay(play);
      if (meta) observations.push({ kind: "listen", meta });
    }
    return {
      observations,
      nextCursor: latest > 0 ? String(latest) : null,
      playingNowUnknown: true,
    };
  }
}
