import { randomBytes } from "node:crypto";
import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import {
  ScrobblerModeSchema,
  modeImports,
  type ScrobblerAuthorize,
  type ScrobblerMode,
} from "@questorylabs/shared";
import { CacheService } from "../../../cache/cache.service";
import { OutboundTargetError } from "../../../lib/outbound-url-guard";
import {
  isCustomLastFmConfigured,
  isLibreFmConfigured,
  resolveScrobblerCallbackUri,
} from "../../lib/runtime-config";
import { decryptSecret, encryptSecret } from "../scrobbler-crypto";
import {
  customAudioscrobblerClient,
  LibreFmClient,
  type CustomCredentials,
} from "../scrobbler-endpoints";
import { ScrobblerConnections } from "../scrobbler.connections";
import {
  LIBREFM_AUTH_URL,
  SCROBBLER_AUTH_TOKEN_TTL_SECONDS,
  scrobblerAuthCacheKey,
} from "../scrobbler.constants";
import { ScrobblerLoop } from "../scrobbler.loop";
import type { AudioscrobblerClient } from "./audioscrobbler.client";

export type WebAuthProvider = "librefm" | "lastfm_custom";

export const AUTH_STATE_PATTERN = /^[A-Za-z0-9_-]{32}$/;

type Pending = {
  userId: string;
  mode: ScrobblerMode;
  apiUrl?: string;
  authUrl?: string;
  credentials?: CustomCredentials;
};

type Setup = {
  client: AudioscrobblerClient;
  apiKey: string;
  authUrl: string;
  pending: Omit<Pending, "userId" | "mode">;
};

function defaultAuthUrl(apiUrl: string): string {
  return new URL("/api/auth/", apiUrl).toString();
}

@Injectable()
export class AudioscrobblerAuth {
  private readonly logger = new Logger(AudioscrobblerAuth.name);

  constructor(
    private readonly librefm: LibreFmClient,
    private readonly connections: ScrobblerConnections,
    private readonly cache: CacheService,
    private readonly loop: ScrobblerLoop,
  ) {}

  async authorizeUrl(
    userId: string,
    provider: WebAuthProvider,
    body: ScrobblerAuthorize,
  ): Promise<string> {
    const setup = this.setup(provider, body);
    await this.getToken(setup.client);
    const state = randomBytes(24).toString("base64url");
    const pending: Pending = { userId, mode: body.mode, ...setup.pending };
    await this.cache.setJson(
      scrobblerAuthCacheKey(provider, state),
      encryptSecret(JSON.stringify(pending)),
      SCROBBLER_AUTH_TOKEN_TTL_SECONDS,
    );
    const url = new URL(setup.authUrl);
    url.searchParams.set("api_key", setup.apiKey);
    url.searchParams.set("cb", `${resolveScrobblerCallbackUri(provider)}/${state}`);
    return url.toString();
  }

  async complete(
    provider: WebAuthProvider,
    state: string,
    token: string,
  ): Promise<{ userId: string }> {
    const pending = await this.loadPending(provider, state);
    if (!pending) throw new BadRequestException("invalid_state");
    const client =
      provider === "librefm"
        ? this.librefm
        : pending.apiUrl && pending.credentials
          ? customAudioscrobblerClient(pending.apiUrl, pending.credentials)
          : null;
    if (!client) throw new BadRequestException("invalid_state");

    const data = await client.getSession(token);
    const sessionKey = data.session?.key;
    const username = data.session?.name;
    if (!sessionKey || !username) {
      throw new BadRequestException("Scrobbler session exchange failed");
    }
    await this.connections.upsert({
      userId: pending.userId,
      provider,
      accessToken: sessionKey,
      externalUserId: username,
      mode: pending.mode,
      baseUrl: pending.apiUrl ?? null,
      authUrl: pending.authUrl ?? null,
      credentials: pending.credentials ?? null,
    });
    await this.cache.del(scrobblerAuthCacheKey(provider, state));
    if (modeImports(pending.mode)) {
      void this.loop.pollNow(pending.userId, provider).catch((err) =>
        this.logger.warn(
          `${provider} catch-up failed: ${err instanceof Error ? err.message : String(err)}`,
        ),
      );
    }
    return { userId: pending.userId };
  }

  private setup(provider: WebAuthProvider, body: ScrobblerAuthorize): Setup {
    if (provider === "librefm") {
      if (!isLibreFmConfigured()) {
        throw new BadRequestException(
          "LIBREFM_API_KEY, LIBREFM_API_SECRET, and SCROBBLER_CALLBACK_BASE_URL must be set",
        );
      }
      return {
        client: this.librefm,
        apiKey: this.librefm.apiKey,
        authUrl: LIBREFM_AUTH_URL,
        pending: {},
      };
    }
    if (!isCustomLastFmConfigured()) {
      throw new BadRequestException("SCROBBLER_CALLBACK_BASE_URL must be set");
    }
    if (!body.apiUrl || !body.apiKey || !body.apiSecret) {
      throw new BadRequestException("apiUrl, apiKey, and apiSecret are required");
    }
    const credentials = { apiKey: body.apiKey, apiSecret: body.apiSecret };
    const authUrl = body.authUrl ?? defaultAuthUrl(body.apiUrl);
    return {
      client: customAudioscrobblerClient(body.apiUrl, credentials),
      apiKey: body.apiKey,
      authUrl,
      pending: { apiUrl: body.apiUrl, authUrl, credentials },
    };
  }

  private async getToken(client: AudioscrobblerClient): Promise<{ token: string }> {
    let token: string | undefined;
    try {
      token = (await client.getToken()).token;
    } catch (err) {
      if (err instanceof OutboundTargetError) {
        throw new BadRequestException("Scrobbler URL is not allowed");
      }
      this.logger.warn(
        `Scrobbler token request failed: ${err instanceof Error ? err.name : "unknown"}`,
      );
      throw new BadRequestException("Could not reach the scrobbler server");
    }
    if (!token) throw new BadRequestException("Scrobbler did not return a token");
    return { token };
  }

  private async loadPending(
    provider: WebAuthProvider,
    state: string,
  ): Promise<Pending | null> {
    const raw = await this.cache.getJson<string>(scrobblerAuthCacheKey(provider, state));
    if (typeof raw !== "string" || !raw) return null;
    try {
      const parsed = JSON.parse(decryptSecret(raw)) as Pending;
      if (typeof parsed.userId !== "string") return null;
      const mode = ScrobblerModeSchema.safeParse(parsed.mode);
      return { ...parsed, mode: mode.success ? mode.data : "import" };
    } catch {
      return null;
    }
  }
}
