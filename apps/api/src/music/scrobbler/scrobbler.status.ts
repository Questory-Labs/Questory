import { ConflictException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import {
  SCROBBLER_CONNECT_PROVIDERS,
  SCROBBLER_PROVIDER_FLAGS,
  SCROBBLER_PROVIDER_LABELS,
  type MusicScrobblerStatus,
  type ScrobblerConnectProvider,
  type ScrobblerMode,
  type ScrobblerProviderAvailability,
  modeImports,
} from "@questorylabs/shared";
import { FeatureFlagsService } from "../../features/feature-flags.service";
import {
  isCustomLastFmConfigured,
  isLastFmConfigured,
  isLibreFmConfigured,
} from "../lib/runtime-config";
import { AudioscrobblerAuth } from "./audioscrobbler/audioscrobbler.auth";
import { LastFmAuth } from "./lastfm/lastfm.auth";
import { ScrobblerConnections } from "./scrobbler.connections";
import type { MusicScrobblerProviderId } from "./scrobbler.constants";
import { ScrobblerLoop } from "./scrobbler.loop";

const CONFIGURED: Record<ScrobblerConnectProvider, () => boolean> = {
  lastfm: isLastFmConfigured,
  librefm: isLibreFmConfigured,
  lastfm_custom: isCustomLastFmConfigured,
  listenbrainz: () => true,
  listenbrainz_custom: () => true,
};

@Injectable()
export class ScrobblerStatusService {
  private readonly logger = new Logger(ScrobblerStatusService.name);

  constructor(
    private readonly connections: ScrobblerConnections,
    private readonly lastfm: LastFmAuth,
    private readonly audioscrobbler: AudioscrobblerAuth,
    private readonly flags: FeatureFlagsService,
    private readonly loop: ScrobblerLoop,
  ) {}

  async setMode(userId: string, mode: ScrobblerMode): Promise<MusicScrobblerStatus> {
    const conn = await this.connections.setMode(userId, mode);
    if (modeImports(mode)) {
      void this.loop
        .pollNow(userId, conn.provider as MusicScrobblerProviderId)
        .catch((err) => this.logger.warn(`Catch-up failed: ${String(err)}`));
    }
    return this.status(userId);
  }

  async disconnect(userId: string) {
    const active = await this.connections.active(userId);
    if (!active) throw new NotFoundException("Scrobbler not connected");
    return this.connections.disconnect(userId, active.provider as MusicScrobblerProviderId);
  }

  async status(userId: string): Promise<MusicScrobblerStatus> {
    await this.lastfm.finishPending(userId);
    await this.audioscrobbler.finishPending(userId, "librefm");
    await this.audioscrobbler.finishPending(userId, "lastfm_custom");
    const [legacy, active, providers] = await Promise.all([
      this.connections.lastFmStatus(userId),
      this.connections.connectionStatus(userId),
      this.providers(),
    ]);
    return { ...legacy, active, providers };
  }

  async assertAvailable(userId: string, provider: ScrobblerConnectProvider) {
    const active = await this.connections.active(userId);
    if (active && active.provider !== provider) {
      const label =
        SCROBBLER_PROVIDER_LABELS[active.provider as ScrobblerConnectProvider] ??
        active.provider;
      throw new ConflictException(`Disconnect ${label} first`);
    }
  }

  private async providers(): Promise<MusicScrobblerStatus["providers"]> {
    const entries = await Promise.all(
      SCROBBLER_CONNECT_PROVIDERS.map(
        async (provider): Promise<[ScrobblerConnectProvider, ScrobblerProviderAvailability]> => [
          provider,
          {
            configured: CONFIGURED[provider](),
            enabled: await this.flags.isSourceEnabled(SCROBBLER_PROVIDER_FLAGS[provider]),
          },
        ],
      ),
    );
    return Object.fromEntries(entries) as MusicScrobblerStatus["providers"];
  }
}
