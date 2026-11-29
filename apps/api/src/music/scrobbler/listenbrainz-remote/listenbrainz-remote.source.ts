import { Injectable } from "@nestjs/common";
import { ScrobblerEndpoints } from "../scrobbler-endpoints";
import {
  LISTENBRAINZ_MAX_RPS,
  LISTENBRAINZ_MAX_PAGE_COUNT,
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
  type RemoteListen,
} from "./listenbrainz-remote.client";
import {
  isQuestoryForwarded,
  mapRemoteListen,
  remoteListenedAt,
} from "./listenbrainz-remote.map";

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

    let listens: RemoteListen[];
    try {
      listens = await this.client.getListens(endpoint, user, minTs);
      if (listens.length >= LISTENBRAINZ_PAGE_COUNT && this.stuck(listens, minTs)) {
        listens = await this.client.getListens(endpoint, user, minTs, LISTENBRAINZ_MAX_PAGE_COUNT);
      }
    } catch (err) {
      if (err instanceof ListenBrainzRemoteError && err.authFailed) {
        return { observations: [], authFailed: true, error: err.message };
      }
      throw err;
    }

    let playing: RemoteListen | null = null;
    let playingNowUnknown = false;
    try {
      playing = await this.client.getPlayingNow(endpoint, user);
    } catch (err) {
      if (err instanceof ListenBrainzRemoteError && err.authFailed) {
        return { observations: [], authFailed: true, error: err.message };
      }
      playingNowUnknown = true;
    }

    const observations: ScrobbleObservation[] = [];
    let maxTs = minTs;
    for (const listen of listens) {
      const ts = remoteListenedAt(listen);
      if (ts === null || ts <= minTs) continue;
      if (ts > maxTs) maxTs = ts;
      const meta = mapRemoteListen(listen, "listen", this.id);
      if (!meta) continue;
      observations.push(
        isQuestoryForwarded(listen)
          ? { kind: "listen", meta, forwardedMarker: true }
          : { kind: "listen", meta },
      );
    }
    if (playing && !isQuestoryForwarded(playing)) {
      const meta = mapRemoteListen(playing, "playing_now", this.id);
      if (meta) observations.push({ kind: "playing_now", meta });
    }
    const result: ScrobblePollResult = { observations };
    if (playingNowUnknown) result.playingNowUnknown = true;
    if (listens.length >= LISTENBRAINZ_PAGE_COUNT) {
      if (maxTs - 1 > minTs) {
        result.nextCursor = String(maxTs - 1);
      } else if (listens.length >= LISTENBRAINZ_MAX_PAGE_COUNT) {
        result.nextCursor = String(minTs);
        result.error = "ListenBrainz page full of same-second listens";
      } else {
        result.nextCursor = String(maxTs);
      }
    } else {
      result.nextCursor = String(maxTs);
    }
    return result;
  }

  private stuck(listens: RemoteListen[], minTs: number): boolean {
    let maxTs = minTs;
    for (const listen of listens) {
      const ts = remoteListenedAt(listen);
      if (ts !== null && ts > maxTs) maxTs = ts;
    }
    return maxTs - 1 <= minTs;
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
