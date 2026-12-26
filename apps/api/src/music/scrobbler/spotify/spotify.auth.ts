import { createHash, randomBytes } from "node:crypto";
import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import { CacheService } from "../../../cache/cache.service";
import { isSpotifyConfigured, resolveSpotifyRedirectUri } from "../../lib/runtime-config";
import { decryptSecret, encryptSecret } from "../scrobbler-crypto";
import { decodeSpotifyCredentials } from "../scrobbler-endpoints";
import { ScrobblerConnections } from "../scrobbler.connections";
import {
  SCROBBLER_AUTH_TOKEN_TTL_SECONDS,
  SPOTIFY_SCOPE,
  scrobblerAuthCacheKey,
} from "../scrobbler.constants";
import { ScrobblerLoop } from "../scrobbler.loop";
import { SpotifyClient } from "./spotify.client";

type Pending = { userId: string; clientId: string; verifier: string };

@Injectable()
export class SpotifyAuth {
  private readonly logger = new Logger(SpotifyAuth.name);

  constructor(
    private readonly client: SpotifyClient,
    private readonly connections: ScrobblerConnections,
    private readonly cache: CacheService,
    private readonly loop: ScrobblerLoop,
  ) {}

  async authorizeUrl(userId: string, requestedClientId?: string): Promise<string> {
    if (!isSpotifyConfigured()) {
      throw new BadRequestException("SCROBBLER_CALLBACK_BASE_URL must be set");
    }
    const clientId = requestedClientId ?? (await this.savedClientId(userId));
    if (!clientId) throw new BadRequestException("Spotify Client ID is required");

    const state = randomBytes(24).toString("base64url");
    const verifier = randomBytes(48).toString("base64url");
    const pending: Pending = { userId, clientId, verifier };
    await this.cache.setJson(
      scrobblerAuthCacheKey("spotify", state),
      encryptSecret(JSON.stringify(pending)),
      SCROBBLER_AUTH_TOKEN_TTL_SECONDS,
    );
    const url = new URL("https://accounts.spotify.com/authorize");
    url.search = new URLSearchParams({
      client_id: clientId,
      response_type: "code",
      redirect_uri: resolveSpotifyRedirectUri(),
      scope: SPOTIFY_SCOPE,
      state,
      code_challenge_method: "S256",
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    }).toString();
    return url.toString();
  }

  async complete(state: string, code: string): Promise<void> {
    const key = scrobblerAuthCacheKey("spotify", state);
    const pending = await this.loadPending(key);
    if (!pending) throw new BadRequestException("invalid_state");
    await this.cache.del(key);

    const tokens = await this.client.exchangeCode({
      clientId: pending.clientId,
      code,
      verifier: pending.verifier,
      redirectUri: resolveSpotifyRedirectUri(),
    });
    if (!tokens.refreshToken) {
      throw new BadRequestException("Spotify did not return a refresh token");
    }
    const profile = await this.client.me(tokens.accessToken);
    await this.connections.upsert({
      userId: pending.userId,
      provider: "spotify",
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresAt: tokens.expiresAt,
      externalUserId: profile.id,
      credentials: { clientId: pending.clientId, displayName: profile.displayName },
    });
    void this.loop.pollNow(pending.userId, "spotify").catch((err) =>
      this.logger.warn(
        `Spotify catch-up failed: ${err instanceof Error ? err.message : String(err)}`,
      ),
    );
  }

  private async savedClientId(userId: string): Promise<string | null> {
    const conn = await this.connections.get(userId, "spotify");
    return decodeSpotifyCredentials(conn?.credentials)?.clientId ?? null;
  }

  private async loadPending(key: string): Promise<Pending | null> {
    const raw = await this.cache.getJson<string>(key);
    if (typeof raw !== "string" || !raw) return null;
    try {
      const parsed = JSON.parse(decryptSecret(raw)) as Partial<Pending>;
      const { userId, clientId, verifier } = parsed;
      return userId && clientId && verifier ? { userId, clientId, verifier } : null;
    } catch {
      return null;
    }
  }
}
