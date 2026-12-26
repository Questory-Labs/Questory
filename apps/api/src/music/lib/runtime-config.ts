export type AppMode = "local" | "selfhosted" | "selfhosted-full" | "production";

export function resolveAppMode(): AppMode {
  const raw = (process.env.APP_MODE || "local").toLowerCase().trim();
  if (
    raw === "local" ||
    raw === "selfhosted" ||
    raw === "selfhosted-full" ||
    raw === "production"
  ) {
    return raw;
  }
  return "local";
}

export function resolveDbProvider(): "sqlite" | "postgresql" {
  const explicit = (process.env.DATABASE_PROVIDER || "").toLowerCase().trim();
  if (explicit === "sqlite" || explicit === "sqlite3") return "sqlite";
  if (explicit === "postgres" || explicit === "postgresql") return "postgresql";

  const url = process.env.DATABASE_URL || "";
  if (url.startsWith("file:")) return "sqlite";
  if (url.startsWith("postgres://") || url.startsWith("postgresql://")) {
    return "postgresql";
  }
  return "sqlite";
}

export function resolveLastFmApiKey(): string {
  return (process.env.LASTFM_API_KEY || "").trim();
}

export function resolveLastFmApiSecret(): string {
  return (process.env.LASTFM_API_SECRET || "").trim();
}

export function resolveLastFmRedirectUri(): string {
  const explicit = (process.env.LASTFM_REDIRECT_URI || "").trim();
  if (explicit) return explicit;
  const port = Number(process.env.API_PORT || 4000);
  const fallbackPort = Number.isFinite(port) && port > 0 ? port : 4000;
  return `http://localhost:${fallbackPort}/v1/music/scrobbler/lastfm/callback`;
}

export function isLastFmConfigured(): boolean {
  return Boolean(
    resolveLastFmApiKey() &&
      resolveLastFmApiSecret() &&
      (process.env.LASTFM_REDIRECT_URI || "").trim(),
  );
}

export function resolveLibreFmApiKey(): string {
  return (process.env.LIBREFM_API_KEY || "").trim();
}

export function resolveLibreFmApiSecret(): string {
  return (process.env.LIBREFM_API_SECRET || "").trim();
}

export function resolveScrobblerCallbackUri(provider: string): string {
  const explicit = (process.env.SCROBBLER_CALLBACK_BASE_URL || "").trim();
  const base = explicit
    ? explicit.replace(/\/$/, "")
    : `http://localhost:${resolveApiPort()}/v1/music/scrobbler/callback`;
  return `${base}/${provider}`;
}

export function isLibreFmConfigured(): boolean {
  return Boolean(
    resolveLibreFmApiKey() &&
      resolveLibreFmApiSecret() &&
      (process.env.SCROBBLER_CALLBACK_BASE_URL || "").trim(),
  );
}

export function isCustomLastFmConfigured(): boolean {
  return Boolean((process.env.SCROBBLER_CALLBACK_BASE_URL || "").trim());
}

export function isSpotifyConfigured(): boolean {
  return Boolean((process.env.SCROBBLER_CALLBACK_BASE_URL || "").trim());
}

export function resolveSpotifyRedirectUri(): string {
  return resolveScrobblerCallbackUri("spotify").replace(
    /^http:\/\/localhost(?=[:/])/i,
    "http://127.0.0.1",
  );
}

export function scrobblerAllowsPrivateHosts(): boolean {
  return /^(1|true|yes)$/i.test(
    (process.env.SCROBBLER_ALLOW_PRIVATE_HOSTS || "").trim(),
  );
}

function resolveApiPort(): number {
  const port = Number(process.env.API_PORT || 4000);
  return Number.isFinite(port) && port > 0 ? port : 4000;
}
