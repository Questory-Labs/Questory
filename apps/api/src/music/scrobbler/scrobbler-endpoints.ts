import { Injectable } from "@nestjs/common";
import {
  resolveLibreFmApiKey,
  resolveLibreFmApiSecret,
} from "../lib/runtime-config";
import { AudioscrobblerClient } from "./audioscrobbler/audioscrobbler.client";
import { LastFmClient } from "./lastfm/lastfm.client";
import type { ListenBrainzEndpoint } from "./listenbrainz-remote/listenbrainz-remote.client";
import { decryptSecret } from "./scrobbler-crypto";
import { LIBREFM_API, LISTENBRAINZ_DEFAULT_API } from "./scrobbler.constants";
import type { SourceConn } from "./scrobbler.types";

export type CustomCredentials = { apiKey: string; apiSecret: string };

export type SpotifyCredentials = { clientId: string; displayName: string };

export function decodeSpotifyCredentials(
  raw: string | null | undefined,
): SpotifyCredentials | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(decryptSecret(raw)) as Partial<SpotifyCredentials>;
    if (typeof parsed.clientId !== "string" || typeof parsed.displayName !== "string") {
      return null;
    }
    return { clientId: parsed.clientId, displayName: parsed.displayName };
  } catch {
    return null;
  }
}

export function decodeCustomCredentials(raw: string | null | undefined): CustomCredentials | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(decryptSecret(raw)) as Partial<CustomCredentials>;
    if (typeof parsed.apiKey !== "string" || typeof parsed.apiSecret !== "string") {
      return null;
    }
    return { apiKey: parsed.apiKey, apiSecret: parsed.apiSecret };
  } catch {
    return null;
  }
}

@Injectable()
export class LibreFmClient extends AudioscrobblerClient {
  constructor() {
    super(() => ({
      apiUrl: LIBREFM_API,
      apiKey: resolveLibreFmApiKey(),
      apiSecret: resolveLibreFmApiSecret(),
      guarded: false,
      label: "Libre.fm",
    }));
  }
}

export function customAudioscrobblerClient(
  apiUrl: string,
  credentials: CustomCredentials,
): AudioscrobblerClient {
  return new AudioscrobblerClient(() => ({
    apiUrl,
    apiKey: credentials.apiKey,
    apiSecret: credentials.apiSecret,
    guarded: true,
    label: "Custom scrobbler",
  }));
}

@Injectable()
export class ScrobblerEndpoints {
  constructor(
    private readonly lastfm: LastFmClient,
    private readonly librefm: LibreFmClient,
  ) {}

  audioscrobbler(conn: SourceConn): AudioscrobblerClient | null {
    if (conn.provider === "lastfm") return this.lastfm;
    if (conn.provider === "librefm") return this.librefm;
    if (conn.provider !== "lastfm_custom" || !conn.baseUrl) return null;
    const credentials = decodeCustomCredentials(conn.credentials);
    return credentials ? customAudioscrobblerClient(conn.baseUrl, credentials) : null;
  }

  listenbrainz(conn: SourceConn): ListenBrainzEndpoint | null {
    let baseUrl: string;
    let guarded: boolean;
    if (conn.provider === "listenbrainz") {
      baseUrl = LISTENBRAINZ_DEFAULT_API;
      guarded = false;
    } else if (conn.provider === "listenbrainz_custom" && conn.baseUrl) {
      baseUrl = conn.baseUrl;
      guarded = true;
    } else {
      return null;
    }
    try {
      return { baseUrl, token: decryptSecret(conn.accessToken), guarded };
    } catch {
      return null;
    }
  }
}
