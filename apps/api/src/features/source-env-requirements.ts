import type { FeatureSource } from "@questorylabs/shared";

export const SOURCE_REQUIRED_ENV: Partial<Record<FeatureSource, readonly string[]>> = {
  lastfm: ["LASTFM_API_KEY", "LASTFM_API_SECRET", "LASTFM_REDIRECT_URI"],
  librefm: ["LIBREFM_API_KEY", "LIBREFM_API_SECRET", "SCROBBLER_CALLBACK_BASE_URL"],
  trakt: ["TRAKT_CLIENT_ID", "TRAKT_CLIENT_SECRET"],
  tmdb: ["TMDB_API_KEY"],
  anilist: ["ANILIST_CLIENT_ID", "ANILIST_CLIENT_SECRET"],
  mal: ["MAL_CLIENT_ID", "MAL_CLIENT_SECRET"],
  shikimori: ["SHIKIMORI_CLIENT_ID", "SHIKIMORI_CLIENT_SECRET"],
  bangumi: ["BANGUMI_CLIENT_ID", "BANGUMI_CLIENT_SECRET"],
};

export function missingSourceEnv(
  source: FeatureSource,
  env: NodeJS.ProcessEnv = process.env,
): string[] {
  return (SOURCE_REQUIRED_ENV[source] ?? []).filter((name) => !(env[name] ?? "").trim());
}
