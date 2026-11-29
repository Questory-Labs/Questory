import type { IncomingListenMeta } from "../../catalog/catalog.service";
import {
  QUESTORY_FORWARD_CLIENT,
  scrobblerSubmissionClient,
} from "../scrobbler.constants";
import type { RemoteListen } from "./listenbrainz-remote.client";

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

const MAX_DURATION_MS = 2_147_483_647;

function validMs(ms: number): number | null {
  const rounded = Math.round(ms);
  return Number.isInteger(rounded) && rounded > 0 && rounded <= MAX_DURATION_MS
    ? rounded
    : null;
}

function durationMs(info: Record<string, unknown>): number | null {
  return validMs(Number(info.duration_ms)) ?? validMs(Number(info.duration) * 1000);
}

export function remoteListenedAt(listen: RemoteListen): number | null {
  const ts = Number(listen.listened_at);
  if (!Number.isFinite(ts) || ts <= 0) return null;
  return Number.isNaN(new Date(ts * 1000).getTime()) ? null : ts;
}

export function isQuestoryForwarded(listen: RemoteListen): boolean {
  return listen.track_metadata?.additional_info?.submission_client === QUESTORY_FORWARD_CLIENT;
}

export function mapRemoteListen(
  listen: RemoteListen,
  kind: "playing_now" | "listen",
  provider: string,
): IncomingListenMeta | null {
  const meta = listen.track_metadata;
  const trackName = str(meta?.track_name);
  const artistName = str(meta?.artist_name);
  if (!trackName || !artistName) return null;

  let listenedAt = new Date();
  if (kind === "listen") {
    const ts = remoteListenedAt(listen);
    if (ts === null) return null;
    listenedAt = new Date(ts * 1000);
  }

  const info = meta?.additional_info ?? {};
  const artistMbids = Array.isArray(info.artist_mbids)
    ? info.artist_mbids.filter((id): id is string => typeof id === "string" && id.length > 0)
    : [];

  return {
    artistName,
    trackName,
    releaseName: str(meta?.release_name),
    listenedAt,
    listenType: kind === "playing_now" ? "playing_now" : "single",
    recordingMbid: str(info.recording_mbid),
    releaseMbid: str(info.release_mbid),
    artistMbids: artistMbids.length ? artistMbids : undefined,
    durationMs: durationMs(info),
    musicService: provider,
    submissionClient: scrobblerSubmissionClient(provider),
  };
}
