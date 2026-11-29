import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import { modeImports, type ListenBrainzConnect } from "@questorylabs/shared";
import { OutboundTargetError } from "../../../lib/outbound-url-guard";
import { ScrobblerConnections } from "../scrobbler.connections";
import { LISTENBRAINZ_DEFAULT_API } from "../scrobbler.constants";
import { ScrobblerLoop } from "../scrobbler.loop";
import {
  ListenBrainzRemoteClient,
  ListenBrainzRemoteError,
} from "./listenbrainz-remote.client";

export type TokenProvider = "listenbrainz" | "listenbrainz_custom";

@Injectable()
export class ListenBrainzRemoteAuth {
  private readonly logger = new Logger(ListenBrainzRemoteAuth.name);

  constructor(
    private readonly client: ListenBrainzRemoteClient,
    private readonly connections: ScrobblerConnections,
    private readonly loop: ScrobblerLoop,
  ) {}

  async connect(userId: string, provider: TokenProvider, body: ListenBrainzConnect) {
    const custom = provider === "listenbrainz_custom";
    if (custom && !body.baseUrl) {
      throw new BadRequestException("baseUrl is required");
    }
    const baseUrl = custom ? (body.baseUrl as string) : LISTENBRAINZ_DEFAULT_API;
    const username = await this.validate(baseUrl, body.token, custom);
    if (!username) throw new BadRequestException("Invalid ListenBrainz token");

    await this.connections.upsert({
      userId,
      provider,
      accessToken: body.token,
      externalUserId: username,
      mode: body.mode,
      baseUrl: custom ? baseUrl : null,
    });
    if (modeImports(body.mode)) {
      void this.loop.pollNow(userId, provider).catch((err) =>
        this.logger.warn(
          `${provider} catch-up failed: ${err instanceof Error ? err.message : String(err)}`,
        ),
      );
    }
    return { ok: true as const, username };
  }

  private async validate(baseUrl: string, token: string, guarded: boolean) {
    try {
      return await this.client.validateToken({ baseUrl, token, guarded });
    } catch (err) {
      if (err instanceof ListenBrainzRemoteError && err.authFailed) return null;
      if (err instanceof OutboundTargetError) {
        throw new BadRequestException("Scrobbler URL is not allowed");
      }
      this.logger.warn(
        `ListenBrainz token check failed: ${err instanceof Error ? err.name : "unknown"}`,
      );
      throw new BadRequestException("Could not reach the ListenBrainz server");
    }
  }
}
