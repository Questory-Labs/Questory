import type { IncomingListenMeta } from "../../catalog/catalog.service";
import { scrobblerSubmissionClient } from "../scrobbler.constants";
import type { SpotifyPlay } from "./spotify.client";

export function playedAtMs(play: SpotifyPlay): number | null {
  const ms = Date.parse(play.played_at ?? "");
  return Number.isFinite(ms) && ms > 0 ? ms : null;
}

export function mapSpotifyPlay(play: SpotifyPlay): IncomingListenMeta | null {
  const track = play.track;
  const playedAt = playedAtMs(play);
  const trackName = (track?.name ?? "").trim();
  const artistName = (track?.artists?.[0]?.name ?? "").trim();
  if (!track || playedAt == null || !trackName || !artistName) return null;
  return {
    artistName,
    trackName,
    releaseName: (track.album?.name ?? "").trim() || null,
    listenedAt: new Date(Math.floor(playedAt / 1000) * 1000),
    listenType: "single",
    durationMs: track.duration_ms && track.duration_ms > 0 ? track.duration_ms : null,
    isrc: track.external_ids?.isrc || null,
    spotifyId: track.id || null,
    musicService: "spotify",
    submissionClient: scrobblerSubmissionClient("spotify"),
  };
}
