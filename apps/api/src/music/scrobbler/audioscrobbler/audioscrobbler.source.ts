import { SCROBBLER_PROVIDER_LABELS } from "@questorylabs/shared";
import { ScrobblerConnections } from "../scrobbler.connections";
import {
  LASTFM_CATCHUP_LOOKBACK_MS,
  LASTFM_CATCHUP_MAX_TRACKS,
  LASTFM_MAX_RPS,
  LASTFM_POLL_INTERVAL_MS,
  LASTFM_RECENT_LIMIT,
  type MusicScrobblerProviderId,
} from "../scrobbler.constants";
import type {
  ScrobbleObservation,
  ScrobblePollResult,
  ScrobbleSource,
  SourceConn,
} from "../scrobbler.types";
import {
  isNowPlaying,
  mapLastFmTrack,
  trackUts,
  type LastFmRecentTrack,
} from "../lastfm/lastfm.map";
import { AudioscrobblerClient, LastFmApiError } from "./audioscrobbler.client";

export abstract class AudioscrobblerSource implements ScrobbleSource {
  abstract readonly id: MusicScrobblerProviderId;
  readonly pollIntervalMs: number = LASTFM_POLL_INTERVAL_MS;
  readonly maxRps: number = LASTFM_MAX_RPS;

  constructor(protected readonly connections: ScrobblerConnections) {}

  get label(): string {
    return SCROBBLER_PROVIDER_LABELS[this.id as keyof typeof SCROBBLER_PROVIDER_LABELS] ?? this.id;
  }

  abstract isConfigured(): boolean;

  protected abstract clientFor(conn: SourceConn): AudioscrobblerClient | null;

  async ensureSession(conn: SourceConn): Promise<SourceConn> {
    return conn;
  }

  async poll(conn: SourceConn): Promise<ScrobblePollResult> {
    const user = conn.externalUserId;
    if (!user) {
      return { observations: [], error: `missing ${this.label} username` };
    }
    const client = this.clientFor(conn);
    if (!client) {
      return { observations: [], authFailed: true, error: "missing scrobbler credentials" };
    }

    const sk = this.connections.sessionKey(conn);
    const catchUp = !conn.syncCursor;
    const limit = catchUp ? LASTFM_CATCHUP_MAX_TRACKS : LASTFM_RECENT_LIMIT;
    const fromTs = catchUp
      ? String(Math.floor((Date.now() - LASTFM_CATCHUP_LOOKBACK_MS) / 1000))
      : conn.syncCursor || undefined;

    try {
      const tracks = await client.getRecentTracks({ user, from: fromTs, limit, sk });
      return this.toResult(tracks, conn.syncCursor);
    } catch (err) {
      if (err instanceof LastFmApiError && err.authFailed) {
        return { observations: [], authFailed: true, error: err.message };
      }
      throw err;
    }
  }

  private toResult(
    tracks: LastFmRecentTrack[],
    prevCursor: string | null,
  ): ScrobblePollResult {
    const observations: ScrobbleObservation[] = [];
    let maxUts = prevCursor ? Number(prevCursor) : 0;
    if (!Number.isFinite(maxUts)) maxUts = 0;

    for (const track of tracks) {
      if (isNowPlaying(track)) {
        const meta = mapLastFmTrack(track, "playing_now", this.id);
        if (meta) observations.push({ kind: "playing_now", meta });
        continue;
      }
      const uts = trackUts(track);
      if (uts == null) continue;
      if (prevCursor && uts <= Number(prevCursor)) continue;
      const meta = mapLastFmTrack(track, "listen", this.id);
      if (!meta) continue;
      observations.push({ kind: "listen", meta });
      if (uts > maxUts) maxUts = uts;
    }

    return {
      observations,
      nextCursor: String(maxUts > 0 ? maxUts : Math.floor(Date.now() / 1000)),
    };
  }
}
