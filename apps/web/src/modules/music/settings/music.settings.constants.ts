import type { ScrobblerConnectProvider, ScrobblerMode } from "@questorylabs/shared";

export const MUSIC_ACCEPT =
  ".db,.sqlite,.sqlite3,.json,.zip,application/json,application/zip";

export const SCROBBLER_STATUS_ID = ["music-scrobbler"];

export const SPOTIFY_DASHBOARD_URL = "https://developer.spotify.com/dashboard";

export const SCROBBLER_MODE_OPTIONS: { value: ScrobblerMode; label: string; hint: string }[] = [
  { value: "import", label: "Import", hint: "Poll this account for new listens." },
  { value: "forward", label: "Forward", hint: "Send Questory listens to this account." },
  { value: "both", label: "Both", hint: "Import from and forward to this account." },
];

export const SCROBBLER_PROVIDER_BLURBS: Record<ScrobblerConnectProvider, string> = {
  lastfm: "Sign in with Last.fm.",
  librefm: "Sign in with Libre.fm.",
  lastfm_custom: "Any server speaking the Last.fm 2.0 API. Needs an API key and secret from that server.",
  listenbrainz: "Paste your user token from listenbrainz.org/settings.",
  listenbrainz_custom: "Any server speaking the ListenBrainz API, such as Maloja or Koito.",
};
