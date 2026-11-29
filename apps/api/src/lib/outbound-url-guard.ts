import { lookup } from "node:dns/promises";
import type { LookupAddress } from "node:dns";
import { request as httpsRequest } from "node:https";
import { BlockList, isIP } from "node:net";

const MAX_RESPONSE_BYTES = 5 * 1024 * 1024;

const blocked = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  blocked.addSubnet(net, prefix, "ipv4");
}
for (const [net, prefix] of [
  ["::", 128],
  ["::1", 128],
  ["64:ff9b::", 96],
  ["100::", 64],
  ["2001:db8::", 32],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const) {
  blocked.addSubnet(net, prefix, "ipv6");
}

export class OutboundTargetError extends Error {}

function allowPrivateHosts(): boolean {
  return /^(1|true|yes)$/i.test(process.env.NOTIFICATIONS_ALLOW_PRIVATE_HOSTS?.trim() ?? "");
}

export function isBlockedAddress(address: string): boolean {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  if (mapped) return blocked.check(mapped[1], "ipv4");
  const family = isIP(address);
  if (family === 4) return blocked.check(address, "ipv4");
  if (family === 6) return blocked.check(address, "ipv6");
  return true;
}

function abortable<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(new Error("aborted"));
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new Error("aborted"));
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (v) => {
        signal.removeEventListener("abort", onAbort);
        resolve(v);
      },
      (e) => {
        signal.removeEventListener("abort", onAbort);
        reject(e);
      },
    );
  });
}

type ResolvedTarget = { url: URL; addresses: string[] | null };

async function resolvePublicHttpsTarget(
  raw: string,
  signal?: AbortSignal,
  opts?: { allowPrivate?: boolean },
): Promise<ResolvedTarget> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new OutboundTargetError("Destination URL is invalid");
  }
  if (url.protocol !== "https:") throw new OutboundTargetError("Destination must use https");
  if (url.username || url.password) {
    throw new OutboundTargetError("Destination must not embed credentials");
  }
  if (opts?.allowPrivate ?? allowPrivateHosts()) return { url, addresses: null };
  const host = url.hostname.replace(/^\[|\]$/g, "");
  let addresses: string[];
  if (isIP(host)) {
    addresses = [host];
  } else {
    try {
      const records = await abortable(lookup(host, { all: true, verbatim: true }), signal);
      addresses = records.map((r) => r.address);
    } catch (err) {
      if (signal?.aborted) throw err;
      throw new OutboundTargetError("Destination host could not be resolved");
    }
  }
  if (addresses.length === 0 || addresses.some(isBlockedAddress)) {
    throw new OutboundTargetError("Destination host is not allowed");
  }
  return { url, addresses };
}

export async function assertPublicHttpsTarget(
  raw: string,
  signal?: AbortSignal,
  opts?: { allowPrivate?: boolean },
): Promise<URL> {
  return (await resolvePublicHttpsTarget(raw, signal, opts)).url;
}

type PinnedLookupCallback = (
  err: NodeJS.ErrnoException | null,
  address: string | LookupAddress[],
  family?: number,
) => void;

export function pinnedLookup(addresses: string[]) {
  const records: LookupAddress[] = addresses.map((address) => ({
    address,
    family: isIP(address) === 6 ? 6 : 4,
  }));
  return (
    _hostname: string,
    options: { all?: boolean } | number | undefined,
    callback: PinnedLookupCallback,
  ) => {
    if (typeof options === "object" && options?.all) {
      callback(null, records);
      return;
    }
    callback(null, records[0].address, records[0].family);
  };
}

function toHeaders(raw: Record<string, string | string[] | undefined>): Headers {
  const headers = new Headers();
  for (const [name, value] of Object.entries(raw)) {
    if (value === undefined) continue;
    for (const item of Array.isArray(value) ? value : [value]) headers.append(name, item);
  }
  return headers;
}

function pinnedRequest(
  target: ResolvedTarget,
  init: { method: string; headers?: Record<string, string>; body?: string; signal: AbortSignal },
): Promise<Response> {
  return new Promise<Response>((resolve, reject) => {
    const req = httpsRequest(
      target.url,
      {
        method: init.method,
        headers: {
          ...Object.fromEntries(
            Object.entries(init.headers ?? {}).filter(
              ([name]) => name.toLowerCase() !== "accept-encoding",
            ),
          ),
          "accept-encoding": "identity",
        },
        signal: init.signal,
        ...(target.addresses ? { lookup: pinnedLookup(target.addresses) } : {}),
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400) {
          res.destroy();
          reject(new OutboundTargetError("Destination redirects are not allowed"));
          return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_RESPONSE_BYTES) {
            res.destroy();
            reject(new OutboundTargetError("Destination response is too large"));
            return;
          }
          chunks.push(chunk);
        });
        res.on("error", reject);
        res.on("end", () => {
          const empty = status === 204 || status === 205 || status === 304;
          try {
            resolve(
              new Response(empty ? null : Buffer.concat(chunks), {
                status,
                statusText: res.statusMessage,
                headers: toHeaders(res.headers),
              }),
            );
          } catch (err) {
            reject(err);
          }
        });
      },
    );
    req.on("error", reject);
    req.end(init.body);
  });
}

export async function postToPublicUrl(
  raw: string,
  init: { headers: Record<string, string>; body: string; signal: AbortSignal },
): Promise<Response> {
  const url = await assertPublicHttpsTarget(raw, init.signal);
  const res = await fetch(url, {
    method: "POST",
    headers: init.headers,
    body: init.body,
    signal: init.signal,
    redirect: "manual",
  });
  if (res.status >= 300 && res.status < 400) {
    throw new OutboundTargetError("Destination redirects are not allowed");
  }
  return res;
}

export async function fetchPublicUrl(
  raw: string,
  init: {
    method?: "GET" | "POST";
    headers?: Record<string, string>;
    body?: string;
    signal: AbortSignal;
    allowPrivate?: boolean;
  },
): Promise<Response> {
  const target = await resolvePublicHttpsTarget(raw, init.signal, {
    allowPrivate: init.allowPrivate,
  });
  return pinnedRequest(target, {
    method: init.method ?? "GET",
    headers: init.headers,
    body: init.body,
    signal: init.signal,
  });
}
