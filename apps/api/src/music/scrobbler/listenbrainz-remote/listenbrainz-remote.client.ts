import { Injectable } from "@nestjs/common";
import { joinUrl, scrobblerFetch } from "../scrobbler-http";
import {
  LISTENBRAINZ_PAGE_COUNT,
  QUESTORY_FORWARD_CLIENT,
} from "../scrobbler.constants";
import { ScrobbleForwardError, type ForwardListen } from "../scrobbler.types";

export type ListenBrainzEndpoint = {
  baseUrl: string;
  token: string;
  guarded: boolean;
};

export type RemoteTrackMetadata = {
  artist_name?: string;
  track_name?: string;
  release_name?: string | null;
  additional_info?: Record<string, unknown>;
};

export type RemoteListen = {
  listened_at?: number;
  playing_now?: boolean;
  track_metadata?: RemoteTrackMetadata;
};

export class ListenBrainzRemoteError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ListenBrainzRemoteError";
  }

  get authFailed() {
    return this.status === 401 || this.status === 403;
  }
}

function toTrackMetadata(listen: ForwardListen): RemoteTrackMetadata {
  const info: Record<string, unknown> = {
    submission_client: QUESTORY_FORWARD_CLIENT,
  };
  if (listen.durationMs && listen.durationMs > 0) info.duration_ms = listen.durationMs;
  if (listen.recordingMbid) info.recording_mbid = listen.recordingMbid;
  if (listen.releaseMbid) info.release_mbid = listen.releaseMbid;
  if (listen.artistMbids?.length) info.artist_mbids = listen.artistMbids;
  return {
    artist_name: listen.artistName,
    track_name: listen.trackName,
    ...(listen.releaseName ? { release_name: listen.releaseName } : {}),
    additional_info: info,
  };
}

@Injectable()
export class ListenBrainzRemoteClient {
  private async request<T>(
    endpoint: ListenBrainzEndpoint,
    path: string,
    init: { method?: "GET" | "POST"; body?: unknown; query?: Record<string, string> } = {},
  ): Promise<T> {
    const url = joinUrl(endpoint.baseUrl, path);
    for (const [key, value] of Object.entries(init.query ?? {})) {
      url.searchParams.set(key, value);
    }
    const headers: Record<string, string> = {
      Authorization: `Token ${endpoint.token}`,
      Accept: "application/json",
    };
    if (init.body !== undefined) headers["Content-Type"] = "application/json";
    const res = await scrobblerFetch(
      url,
      {
        method: init.method ?? "GET",
        headers,
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
      },
      endpoint.guarded,
    );
    const text = await res.text();
    if (!res.ok) {
      throw new ListenBrainzRemoteError(
        `ListenBrainz ${path}: HTTP ${res.status}`,
        res.status,
      );
    }
    try {
      return (text ? JSON.parse(text) : {}) as T;
    } catch {
      throw new ListenBrainzRemoteError(
        `ListenBrainz ${path}: invalid JSON`,
        res.status,
      );
    }
  }

  async validateToken(endpoint: ListenBrainzEndpoint): Promise<string | null> {
    const data = await this.request<{ valid?: boolean; user_name?: string }>(
      endpoint,
      "1/validate-token",
    );
    return data.valid === true && typeof data.user_name === "string" && data.user_name.trim()
      ? data.user_name
      : null;
  }

  async getListens(
    endpoint: ListenBrainzEndpoint,
    user: string,
    minTs: number,
    count: number = LISTENBRAINZ_PAGE_COUNT,
  ): Promise<RemoteListen[]> {
    const data = await this.request<{ payload?: { listens?: RemoteListen[] } }>(
      endpoint,
      `1/user/${encodeURIComponent(user)}/listens`,
      {
        query: {
          min_ts: String(minTs),
          count: String(count),
        },
      },
    );
    return Array.isArray(data.payload?.listens) ? data.payload.listens : [];
  }

  async getPlayingNow(
    endpoint: ListenBrainzEndpoint,
    user: string,
  ): Promise<RemoteListen | null> {
    const data = await this.request<{ payload?: { listens?: RemoteListen[] } }>(
      endpoint,
      `1/user/${encodeURIComponent(user)}/playing-now`,
    );
    const listens = data.payload?.listens;
    return Array.isArray(listens) && listens.length ? listens[0] : null;
  }

  async submit(
    endpoint: ListenBrainzEndpoint,
    listenType: "single" | "import" | "playing_now",
    listens: ForwardListen[],
  ): Promise<void> {
    if (!listens.length) return;
    try {
      await this.request(endpoint, "1/submit-listens", {
        method: "POST",
        body: {
          listen_type: listenType,
          payload: listens.map((listen) =>
            listenType === "playing_now"
              ? { track_metadata: toTrackMetadata(listen) }
              : { listened_at: listen.listenedAt, track_metadata: toTrackMetadata(listen) },
          ),
        },
      });
    } catch (err) {
      if (err instanceof ListenBrainzRemoteError) {
        throw new ScrobbleForwardError(err.message, err.authFailed);
      }
      throw err;
    }
  }
}
