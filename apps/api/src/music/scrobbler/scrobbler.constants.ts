export const MUSIC_SCROBBLER_PROVIDERS = [
  "lastfm",
  "librefm",
  "lastfm_custom",
  "listenbrainz",
  "listenbrainz_custom",
  "spotify",
] as const;

export type MusicScrobblerProviderId =
  (typeof MUSIC_SCROBBLER_PROVIDERS)[number];

export const LASTFM_PROVIDER = "lastfm" as const;

export const LASTFM_SUBMISSION_CLIENT = "questory_lastfm";

export function scrobblerSubmissionClient(provider: string): string {
  return `questory_${provider}`;
}

export const QUESTORY_FORWARD_CLIENT = "Questory";
export const SCROBBLER_CATCHUP_LOOKBACK_MS = 7 * 24 * 60 * 60 * 1000;
export const LISTENBRAINZ_DEFAULT_API = "https://api.listenbrainz.org";
export const LIBREFM_API = "https://libre.fm/2.0/";
export const LIBREFM_AUTH_URL = "https://libre.fm/api/auth/";
export const LISTENBRAINZ_POLL_INTERVAL_MS = 60_000;
export const LISTENBRAINZ_MAX_RPS = 2;
export const LISTENBRAINZ_PAGE_COUNT = 100;
export const LISTENBRAINZ_MAX_PAGE_COUNT = 1000;
export const LISTENBRAINZ_SUBMIT_BATCH = 100;
export const AUDIOSCROBBLER_SCROBBLE_BATCH = 50;
export const SCROBBLER_HTTP_TIMEOUT_MS = 15_000;

export const FORWARD_DRAIN_BATCH = 200;
export const FORWARD_ENQUEUE_CHUNK = 500;
export const FORWARD_MAX_ATTEMPTS = 10;
export const FORWARD_BACKOFF_BASE_MS = 30_000;
export const FORWARD_BACKOFF_MAX_MS = 6 * 60 * 60 * 1000;
export const FORWARD_TARGET_CACHE_TTL_SECONDS = 30;
export const FORWARD_DRAIN_BUDGET_MS = 45_000;
export const FORWARD_DRAIN_LOCK_TTL_SECONDS = 120;
export const FORWARD_DRAIN_LOCK_KEY = "scrobbler:outbox:drain";
export const FORWARD_ERROR_MAX_LENGTH = 500;

export function forwardBackoffMs(attempts: number): number {
  const exp = FORWARD_BACKOFF_BASE_MS * 2 ** Math.max(0, attempts - 1);
  return Math.min(FORWARD_BACKOFF_MAX_MS, exp);
}

export function forwardTargetCacheKey(userId: string): string {
  return `scrobbler:forward:${userId}`;
}

export function scrobblerAuthCacheKey(provider: string, token: string): string {
  return `scrobbler:${provider}:auth:${token}`;
}

export function lastFmModeCacheKey(token: string): string {
  return `scrobbler:lastfm:mode:${token}`;
}

export function scrobblerPendingCacheKey(provider: string, userId: string): string {
  return `scrobbler:${provider}:pending:${userId}`;
}

/** Stored on SourceConnection.lastError when the provider session is dead. */
export const SCROBBLER_AUTH_FAILED = "auth_failed";

export const LB_NATIVE_DISABLED_ERROR =
  "ListenBrainz ingest is disabled because Questory native scrobbling is enabled for this user";

export const SCROBBLER_TICK_MS = 5_000;
export const SCROBBLER_CONNECTION_CACHE_MS = 30_000;
export const SCROBBLER_CONNECTION_CACHE_TTL_SECONDS = 30;
export const SCROBBLER_NATIVE_CACHE_TTL_SECONDS = 30;
export const SCROBBLER_AUTH_TOKEN_TTL_SECONDS = 900;

/** Last.fm shared-key ceiling is ~5 req/s — stay under it in the worker. */
export const LASTFM_MAX_RPS = 5;
export const LASTFM_QUEUE_CONCURRENCY = 4;
export const SCROBBLER_QUEUE_NAME = "music-scrobble";

export const LASTFM_POLL_INTERVAL_MS = 30_000;
export const LASTFM_CATCHUP_MAX_TRACKS = 200;
export const LASTFM_CATCHUP_LOOKBACK_MS = SCROBBLER_CATCHUP_LOOKBACK_MS;
export const LASTFM_RECENT_LIMIT = 50;

export const SPOTIFY_POLL_INTERVAL_MS = 5 * 60_000;
export const SPOTIFY_MAX_RPS = 5;
export const SPOTIFY_RECENT_LIMIT = 50;
export const SPOTIFY_REFRESH_MARGIN_MS = 60_000;
export const SPOTIFY_SCOPE = "user-read-recently-played";

export const SCROBBLER_POLL_LOCK_MAX_SECONDS = 60;
export const SCROBBLER_APPLY_LOCK_TTL_SECONDS = 300;
export const CROSS_SOURCE_SLACK_MS = 2 * 60_000;
export const CROSS_SOURCE_DEFAULT_DURATION_MS = 4 * 60_000;
export const CROSS_SOURCE_MAX_DURATION_MS = 30 * 60_000;
export const CROSS_SOURCE_QUERY_CHUNK = 100;

export function scrobblerApplyLockKey(userId: string): string {
  return `scrobbler:apply:${userId}`;
}

export function nativeCacheKey(userId: string): string {
  return `scrobbler:native:${userId}`;
}

export function lastFmAuthCacheKey(token: string): string {
  return scrobblerAuthCacheKey(LASTFM_PROVIDER, token);
}

export function lastFmPendingCacheKey(userId: string): string {
  return scrobblerPendingCacheKey(LASTFM_PROVIDER, userId);
}

export function scrobblerLockKey(provider: string, userId: string): string {
  return `scrobbler:${provider}:${userId}`;
}

export function scrobblerJobId(provider: string, userId: string): string {
  return `poll:${provider}:${userId}`;
}

export function isScrobblerWorkerProcess(): boolean {
  return (process.env.PROCESS_ROLE || "").trim().toLowerCase() === "scrobbler";
}

/** True unless SCROBBLER_IN_API is explicitly false, FALSE, or 0. Empty/unset → on. */
export function isScrobblerInApi(): boolean {
  const raw = (process.env.SCROBBLER_IN_API || "").trim();
  if (!raw) return true;
  return !(raw === "false" || raw === "FALSE" || raw === "0");
}

export function shouldRunScrobblerConsumer(): boolean {
  return isScrobblerWorkerProcess() || isScrobblerInApi();
}

/**
 * Stretch the poll interval so N users at `rps` do not backlog.
 * 1000 users / 5 Last.fm req/s → ~200s between polls per user.
 */
export function scaledPollIntervalMs(
  userCount: number,
  baseIntervalMs: number,
  concurrency: number,
): number {
  const drainMs = Math.ceil(
    (Math.max(1, userCount) / Math.max(1, concurrency)) * 1000,
  );
  return Math.max(baseIntervalMs, drainMs);
}

/** Spread users across a poll interval so they do not thundering-herd. */
export function staggerOffsetMs(userId: string, intervalMs: number): number {
  let hash = 2166136261;
  for (let i = 0; i < userId.length; i++) {
    hash ^= userId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const interval = Math.max(1, intervalMs);
  return Math.abs(hash) % interval;
}
