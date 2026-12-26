import type { IncomingListenMeta } from "../catalog/catalog.service";
import type { MusicScrobblerProviderId } from "./scrobbler.constants";

export type SourceConn = {
  id: string;
  userId: string;
  provider: string;
  externalUserId: string | null;
  accessToken: string;
  refreshToken: string | null;
  expiresAt: Date | null;
  syncCursor: string | null;
  lastSyncedAt: Date | null;
  lastError: string | null;
  mode?: string;
  baseUrl?: string | null;
  authUrl?: string | null;
  credentials?: string | null;
  forwardError?: string | null;
  lastForwardedAt?: Date | null;
};

export type ScrobbleObservation =
  | { kind: "playing_now"; meta: IncomingListenMeta }
  | { kind: "listen"; meta: IncomingListenMeta; forwardedMarker?: boolean };

export type ScrobblePollResult = {
  observations: ScrobbleObservation[];
  nextCursor?: string | null;
  authFailed?: boolean;
  error?: string | null;
  playingNowUnknown?: boolean;
};

export interface ScrobbleSource {
  readonly id: MusicScrobblerProviderId;
  readonly pollIntervalMs: number;
  readonly maxRps: number;
  isConfigured(): boolean;
  ensureSession(conn: SourceConn): Promise<SourceConn>;
  poll(conn: SourceConn): Promise<ScrobblePollResult>;
}

export type ForwardListen = {
  artistName: string;
  trackName: string;
  releaseName?: string | null;
  listenedAt: number;
  durationMs?: number | null;
  recordingMbid?: string | null;
  releaseMbid?: string | null;
  artistMbids?: string[];
};

export class ScrobblerSessionError extends Error {
  constructor(
    message: string,
    readonly accessToken: string,
  ) {
    super(message);
    this.name = "ScrobblerSessionError";
  }
}

export class ScrobbleForwardError extends Error {
  constructor(
    message: string,
    readonly authFailed = false,
  ) {
    super(message);
    this.name = "ScrobbleForwardError";
  }
}
