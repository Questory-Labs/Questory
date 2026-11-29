import { Injectable } from "@nestjs/common";
import { ScrobblerEndpoints } from "../scrobbler-endpoints";
import {
  LISTENBRAINZ_MAX_RPS,
  LISTENBRAINZ_PAGE_COUNT,
  LISTENBRAINZ_POLL_INTERVAL_MS,
  SCROBBLER_CATCHUP_LOOKBACK_MS,
  type MusicScrobblerProviderId,
} from "../scrobbler.constants";
import type {
  ScrobbleObservation,
  ScrobblePollResult,
  ScrobbleSource,
  SourceConn,
} from "../scrobbler.types";
import {
  ListenBrainzRemoteClient,
  ListenBrainzRemoteError,
} from "./listenbrainz-remote.client";
import { isQuestoryForwarded, mapRemoteListen } from "./listenbrainz-remote.map";

export abstract class ListenBrainzRemoteSourceBase implements ScrobbleSource {
  abstract readonly id: MusicScrobblerProviderId;
  readonly pollIntervalMs = LISTENBRAINZ_POLL_INTERVAL_MS;
  readonly maxRps = LISTENBRAINZ_MAX_RPS;

  constructor(
    protected readonly client: ListenBrainzRemoteClient,
    protected readonly endpoints: ScrobblerEndpoints,
  ) {}

  abstract isConfigured(): boolean;

  async ensureSession(conn: SourceConn): Promise<SourceConn> {
    return conn;
  }

  async poll(conn: SourceConn): Promise<ScrobblePollResult> {
    const user = conn.externalUserId;
    if (!user) return { observations: [], error: "missing ListenBrainz username" };
    const endpoint = this.endpoints.listenbrainz(conn);
    if (!endpoint) {
      return { observations: [], authFailed: true, error: "missing ListenBrainz endpoint" };
    }

    const prev = conn.syncCursor ? Number(conn.syncCursor) : NaN;
    const minTs = Number.isFinite(prev) && prev > 0
      ? prev
      : Math.floor((Date.now() - SCROBBLER_CATCHUP_LOOKBACK_MS) / 1000);

    try {
      const [listens, playing] = await Promise.all([
        this.client.getListens(endpoint, user, minTs),
        this.client.getPlayingNow(endpoint, user),
      ]);
      const observations: ScrobbleObservation[] = [];
      let maxTs = minTs;
      for (const listen of listens) {
        const ts = Number(listen.listened_at);
        if (!Number.isFinite(ts) || ts <= minTs) continue;
        if (ts > maxTs) maxTs = ts;
        if (isQuestoryForwarded(listen)) continue;
        const meta = mapRemoteListen(listen, "listen", this.id);
        if (meta) observations.push({ kind: "listen", meta });
      }
      if (playing && !isQuestoryForwarded(playing)) {
        const meta = mapRemoteListen(playing, "playing_now", this.id);
        if (meta) observations.push({ kind: "playing_now", meta });
      }
      const fullPage = listens.length >= LISTENBRAINZ_PAGE_COUNT && maxTs - 1 > minTs;
      return { observations, nextCursor: String(fullPage ? maxTs - 1 : maxTs) };
    } catch (err) {
      if (err instanceof ListenBrainzRemoteError && err.authFailed) {
        return { observations: [], authFailed: true, error: err.message };
      }
      throw err;
    }
  }
}

@Injectable()
export class ListenBrainzRemoteSource extends ListenBrainzRemoteSourceBase {
  readonly id = "listenbrainz" as const;

  constructor(client: ListenBrainzRemoteClient, endpoints: ScrobblerEndpoints) {
    super(client, endpoints);
  }

  isConfigured() {
    return true;
  }
}

@Injectable()
export class CustomListenBrainzSource extends ListenBrainzRemoteSourceBase {
  readonly id = "listenbrainz_custom" as const;

  constructor(client: ListenBrainzRemoteClient, endpoints: ScrobblerEndpoints) {
    super(client, endpoints);
  }

  isConfigured() {
    return true;
  }
}
