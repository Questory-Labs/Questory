import { createHash } from "node:crypto";
import type { LastFmRecentTrack } from "../lastfm/lastfm.map";
import { asTrackArray } from "../lastfm/lastfm.map";
import { scrobblerFetch } from "../scrobbler-http";
import type { ForwardListen } from "../scrobbler.types";

export type AudioscrobblerEndpoint = {
  apiUrl: string;
  apiKey: string;
  apiSecret: string;
  guarded: boolean;
  label: string;
};

export type LastFmError = {
  error: number;
  message?: string;
};

export function signLastFmParams(
  params: Record<string, string>,
  secret: string,
): string {
  const sorted = Object.keys(params)
    .filter((key) => key !== "format" && key !== "callback" && params[key] !== "")
    .sort()
    .map((key) => `${key}${params[key]}`)
    .join("");
  return createHash("md5").update(sorted + secret, "utf8").digest("hex");
}

function isLastFmError(data: unknown): data is LastFmError {
  return (
    typeof data === "object" &&
    data != null &&
    "error" in data &&
    typeof (data as LastFmError).error === "number"
  );
}

export class LastFmApiError extends Error {
  readonly code: number;
  constructor(code: number, message: string) {
    super(message);
    this.code = code;
    this.name = "LastFmApiError";
  }

  get authFailed() {
    return this.code === 9 || this.code === 4;
  }
}

const DAILY_LIMIT_IGNORED_CODE = "5";

type ScrobbleResponseItem = { ignoredMessage?: { code?: string | number } };
type ScrobbleResponse = {
  scrobbles?: { scrobble?: ScrobbleResponseItem | ScrobbleResponseItem[] };
};

function retryableScrobbles(data: ScrobbleResponse): number[] {
  const raw = data.scrobbles?.scrobble;
  const items = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const retry: number[] = [];
  items.forEach((item, i) => {
    if (String(item?.ignoredMessage?.code ?? "0") === DAILY_LIMIT_IGNORED_CODE) retry.push(i);
  });
  return retry;
}

function trackParams(listen: ForwardListen, suffix: string): Record<string, string> {
  const params: Record<string, string> = {
    [`artist${suffix}`]: listen.artistName,
    [`track${suffix}`]: listen.trackName,
  };
  if (listen.releaseName) params[`album${suffix}`] = listen.releaseName;
  if (listen.durationMs && listen.durationMs > 0) {
    params[`duration${suffix}`] = String(Math.round(listen.durationMs / 1000));
  }
  if (listen.recordingMbid) params[`mbid${suffix}`] = listen.recordingMbid;
  return params;
}

export class AudioscrobblerClient {
  constructor(private readonly endpoint: () => AudioscrobblerEndpoint) {}

  get apiKey(): string {
    return this.endpoint().apiKey;
  }

  async call<T>(
    method: string,
    params: Record<string, string> = {},
    httpMethod: "GET" | "POST" = "GET",
  ): Promise<T> {
    const { apiUrl, apiKey, apiSecret, guarded, label } = this.endpoint();
    const signed: Record<string, string> = {
      method,
      api_key: apiKey,
      ...params,
    };
    signed.api_sig = signLastFmParams(signed, apiSecret);
    signed.format = "json";

    const url = new URL(apiUrl);
    let res: Response;
    if (httpMethod === "POST") {
      res = await scrobblerFetch(
        url,
        {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams(signed).toString(),
        },
        guarded,
      );
    } else {
      for (const [key, value] of Object.entries(signed)) {
        url.searchParams.set(key, value);
      }
      res = await scrobblerFetch(url, { method: "GET" }, guarded);
    }

    const text = await res.text();
    let data: unknown;
    try {
      data = JSON.parse(text) as unknown;
    } catch {
      throw new Error(`${label} ${method}: invalid JSON (${res.status})`);
    }
    if (isLastFmError(data)) {
      throw new LastFmApiError(
        data.error,
        data.message || `${label} error ${data.error}`,
      );
    }
    if (!res.ok) {
      throw new Error(`${label} ${method}: HTTP ${res.status}`);
    }
    return data as T;
  }

  getToken() {
    return this.call<{ token: string }>("auth.getToken");
  }

  getSession(token: string) {
    return this.call<{ session: { name: string; key: string } }>(
      "auth.getSession",
      { token },
    );
  }

  async getRecentTracks(opts: {
    user: string;
    from?: string;
    limit: number;
    page?: number;
    sk?: string;
  }) {
    const params: Record<string, string> = {
      user: opts.user,
      limit: String(opts.limit),
      extended: "1",
    };
    if (opts.from) params.from = opts.from;
    if (opts.page) params.page = String(opts.page);
    if (opts.sk) params.sk = opts.sk;
    const data = await this.call<{
      recenttracks?: { track?: LastFmRecentTrack | LastFmRecentTrack[] };
    }>("user.getRecentTracks", params);
    return asTrackArray(data.recenttracks?.track);
  }

  async updateNowPlaying(sk: string, listen: ForwardListen): Promise<void> {
    await this.call("track.updateNowPlaying", { sk, ...trackParams(listen, "") }, "POST");
  }

  async scrobble(sk: string, listens: ForwardListen[]): Promise<number[]> {
    if (!listens.length) return [];
    const params: Record<string, string> = { sk };
    listens.forEach((listen, i) => {
      Object.assign(params, trackParams(listen, `[${i}]`));
      params[`timestamp[${i}]`] = String(listen.listenedAt);
    });
    const data = await this.call<ScrobbleResponse>("track.scrobble", params, "POST");
    return retryableScrobbles(data).filter((i) => i < listens.length);
  }
}
