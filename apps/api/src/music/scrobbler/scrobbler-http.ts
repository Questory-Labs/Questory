import { fetchPublicUrl } from "../../lib/outbound-url-guard";
import { providerFetch } from "../../lib/qhttp-outbound";
import { scrobblerAllowsPrivateHosts } from "../lib/runtime-config";
import { SCROBBLER_HTTP_TIMEOUT_MS } from "./scrobbler.constants";

export type ScrobblerRequest = {
  method?: "GET" | "POST";
  headers?: Record<string, string>;
  body?: string;
};

export async function scrobblerFetch(
  url: URL,
  init: ScrobblerRequest,
  guarded: boolean,
): Promise<Response> {
  if (guarded) {
    return fetchPublicUrl(url.toString(), {
      ...init,
      signal: AbortSignal.timeout(SCROBBLER_HTTP_TIMEOUT_MS),
      allowPrivate: scrobblerAllowsPrivateHosts(),
    });
  }
  return providerFetch(
    url,
    {
      method: init.method ?? "GET",
      headers: init.headers,
      body: init.body,
      signal: AbortSignal.timeout(SCROBBLER_HTTP_TIMEOUT_MS),
    },
    { retries: 1 },
  );
}

export function joinUrl(base: string, path: string): URL {
  const url = new URL(base);
  const prefix = url.pathname.replace(/\/+$/, "");
  url.pathname = `${prefix}/${path.replace(/^\/+/, "")}`;
  url.search = "";
  url.hash = "";
  return url;
}
