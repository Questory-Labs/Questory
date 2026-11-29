import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";

const { lookup, request } = vi.hoisted(() => ({ lookup: vi.fn(), request: vi.fn() }));
vi.mock("node:dns/promises", () => ({ lookup, default: { lookup } }));
vi.mock("node:https", () => ({ request, default: { request } }));

import {
  fetchPublicUrl,
  OutboundTargetError,
  pinnedLookup,
} from "../../src/lib/outbound-url-guard";

type Reply = { status: number; body?: string | Buffer; headers?: Record<string, string> };

function fakeRequest(reply: Reply) {
  return (_url: URL, _opts: unknown, onResponse: (res: unknown) => void) => {
    const req = new EventEmitter() as EventEmitter & { end: (body?: string) => void };
    req.end = (body?: string) => {
      (req as unknown as { sent: string | undefined }).sent = body;
      const res = Object.assign(new PassThrough(), {
        statusCode: reply.status,
        statusMessage: "",
        headers: reply.headers ?? {},
      });
      onResponse(res);
      res.end(reply.body ?? "");
    };
    return req;
  };
}

const fetchMock = request;
const callUrl = (i = 0) => fetchMock.mock.calls[i][0] as URL;
const callOpts = (i = 0) => fetchMock.mock.calls[i][1] as Record<string, unknown>;

const init = (extra: Record<string, unknown> = {}) => ({
  signal: new AbortController().signal,
  ...extra,
});

describe("fetchPublicUrl", () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    vi.stubEnv("NOTIFICATIONS_ALLOW_PRIVATE_HOSTS", "");
    lookup.mockReset();
    lookup.mockResolvedValue([{ address: "93.184.216.34", family: 4 }]);
    fetchMock.mockReset();
    fetchMock.mockImplementation(fakeRequest({ status: 200, body: "{}" }));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("fetches public targets and defaults to GET", async () => {
    const res = await fetchPublicUrl("https://scrobbler.example/2.0/", init({ headers: { a: "b" } }));
    expect(String(callUrl())).toBe("https://scrobbler.example/2.0/");
    expect(callOpts()).toMatchObject({ method: "GET", headers: { a: "b" } });
    expect(callOpts().headers["accept-encoding"]).toBe("identity");
    await expect(res.json()).resolves.toEqual({});
  });

  it("forces identity encoding over a caller-provided Accept-Encoding", async () => {
    await fetchPublicUrl("https://scrobbler.example/", init({ headers: { "Accept-Encoding": "gzip" } }));
    expect(callOpts().headers).toEqual({ "accept-encoding": "identity" });
  });

  it("forwards POST method and body", async () => {
    let sent: string | undefined;
    fetchMock.mockImplementationOnce((url: URL, opts: unknown, cb: (r: unknown) => void) => {
      const req = fakeRequest({ status: 200 })(url, opts, cb);
      const end = req.end;
      req.end = (body?: string) => {
        sent = body;
        end(body);
      };
      return req;
    });
    await fetchPublicUrl("https://scrobbler.example/", init({ method: "POST", body: "x=1" }));
    expect(callOpts()).toMatchObject({ method: "POST" });
    expect(sent).toBe("x=1");
  });

  it("pins the connection to the addresses validated before the request", async () => {
    await fetchPublicUrl("https://scrobbler.example/", init());
    const pinned = callOpts().lookup as (
      host: string,
      opts: { all?: boolean },
      cb: (...args: unknown[]) => void,
    ) => void;
    expect(typeof pinned).toBe("function");
    lookup.mockResolvedValue([{ address: "169.254.169.254", family: 4 }]);
    const cb = vi.fn();
    pinned("scrobbler.example", { all: true }, cb);
    expect(cb).toHaveBeenCalledWith(null, [{ address: "93.184.216.34", family: 4 }]);
    expect(lookup).toHaveBeenCalledTimes(1);
  });

  it("does not pin DNS when private hosts are allowed", async () => {
    await fetchPublicUrl("https://lan.example/", init({ allowPrivate: true }));
    expect(callOpts().lookup).toBeUndefined();
  });

  it("returns response headers", async () => {
    fetchMock.mockImplementationOnce(
      fakeRequest({ status: 200, body: "ok", headers: { "content-type": "text/plain" } }),
    );
    const res = await fetchPublicUrl("https://scrobbler.example/", init());
    expect(res.headers.get("content-type")).toBe("text/plain");
    await expect(res.text()).resolves.toBe("ok");
  });

  it("rejects oversized responses", async () => {
    fetchMock.mockImplementationOnce(
      fakeRequest({ status: 200, body: Buffer.alloc(5 * 1024 * 1024 + 1) }),
    );
    await expect(fetchPublicUrl("https://scrobbler.example/", init())).rejects.toThrow(
      /too large/,
    );
  });

  it.each([
    "https://127.0.0.1/x",
    "https://10.0.0.5/x",
    "https://192.168.1.1/x",
    "https://169.254.169.254/latest",
    "https://[::1]/x",
  ])("blocks literal private/loopback host %s", async (raw) => {
    await expect(fetchPublicUrl(raw, init())).rejects.toBeInstanceOf(OutboundTargetError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("blocks hosts resolving to private addresses", async () => {
    lookup.mockResolvedValueOnce([{ address: "127.0.0.1", family: 4 }]);
    await expect(fetchPublicUrl("https://localtest.me", init())).rejects.toThrow(/not allowed/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects unresolvable hosts", async () => {
    lookup.mockRejectedValueOnce(new Error("ENOTFOUND"));
    await expect(fetchPublicUrl("https://nx.example", init())).rejects.toThrow(/resolved/);
  });

  it("permits private hosts with allowPrivate and skips DNS", async () => {
    await fetchPublicUrl("https://192.168.1.20/apis/lb", init({ allowPrivate: true }));
    expect(lookup).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("allowPrivate=false overrides the notifications opt-in", async () => {
    vi.stubEnv("NOTIFICATIONS_ALLOW_PRIVATE_HOSTS", "true");
    await expect(
      fetchPublicUrl("https://127.0.0.1/x", init({ allowPrivate: false })),
    ).rejects.toThrow(/not allowed/);
  });

  it("falls back to the notifications opt-in when allowPrivate is omitted", async () => {
    vi.stubEnv("NOTIFICATIONS_ALLOW_PRIVATE_HOSTS", "true");
    await fetchPublicUrl("https://127.0.0.1/x", init());
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rejects non-https even with allowPrivate", async () => {
    await expect(
      fetchPublicUrl("http://scrobbler.example/", init({ allowPrivate: true })),
    ).rejects.toThrow(/https/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects embedded credentials", async () => {
    await expect(fetchPublicUrl("https://u:p@scrobbler.example/", init())).rejects.toThrow(
      /credentials/,
    );
  });

  it("refuses redirect responses", async () => {
    fetchMock.mockImplementationOnce(fakeRequest({ status: 301 }));
    await expect(fetchPublicUrl("https://scrobbler.example/", init())).rejects.toThrow(
      /redirects/,
    );
  });

  it("returns non-redirect error responses to the caller", async () => {
    fetchMock.mockImplementationOnce(fakeRequest({ status: 500 }));
    await expect(fetchPublicUrl("https://scrobbler.example/", init())).resolves.toMatchObject({
      status: 500,
    });
  });

  it("rejects when the signal is already aborted during DNS", async () => {
    const ctrl = new AbortController();
    ctrl.abort();
    await expect(fetchPublicUrl("https://scrobbler.example/", { signal: ctrl.signal })).rejects.toThrow(
      /aborted/,
    );
  });
});

describe("pinnedLookup", () => {
  it("answers single-address lookups with the first pinned address", () => {
    const cb = vi.fn();
    pinnedLookup(["2606:2800::1", "93.184.216.34"])("h", {}, cb);
    expect(cb).toHaveBeenCalledWith(null, "2606:2800::1", 6);
  });
});
