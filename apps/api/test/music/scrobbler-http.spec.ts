import { beforeEach, describe, expect, it, vi } from "vitest";

const { providerFetch, fetchPublicUrl } = vi.hoisted(() => ({
  providerFetch: vi.fn(),
  fetchPublicUrl: vi.fn(),
}));
vi.mock("../../src/lib/qhttp-outbound", () => ({ providerFetch }));
vi.mock("../../src/lib/outbound-url-guard", () => ({ fetchPublicUrl }));

import { joinUrl, scrobblerFetch } from "../../src/music/scrobbler/scrobbler-http";

describe("scrobblerFetch", () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    providerFetch.mockReset();
    fetchPublicUrl.mockReset();
    providerFetch.mockResolvedValue(new Response("{}"));
    fetchPublicUrl.mockResolvedValue(new Response("{}"));
  });

  it("uses providerFetch with one retry when unguarded", async () => {
    const url = new URL("https://api.example/x");
    await scrobblerFetch(url, { method: "POST", headers: { a: "b" }, body: "z" }, false);
    expect(fetchPublicUrl).not.toHaveBeenCalled();
    const [sentUrl, init, opts] = providerFetch.mock.calls[0];
    expect(sentUrl).toBe(url);
    expect(init).toMatchObject({ method: "POST", headers: { a: "b" }, body: "z" });
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(opts).toEqual({ retries: 1 });
  });

  it("defaults the unguarded method to GET", async () => {
    await scrobblerFetch(new URL("https://api.example/x"), {}, false);
    expect(providerFetch.mock.calls[0][1].method).toBe("GET");
  });

  it("uses fetchPublicUrl when guarded and passes allowPrivate=false by default", async () => {
    await scrobblerFetch(new URL("https://self.example/a?b=1"), { method: "GET" }, true);
    expect(providerFetch).not.toHaveBeenCalled();
    const [raw, init] = fetchPublicUrl.mock.calls[0];
    expect(raw).toBe("https://self.example/a?b=1");
    expect(init.method).toBe("GET");
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(init.allowPrivate).toBe(false);
  });

  it("passes allowPrivate=true when SCROBBLER_ALLOW_PRIVATE_HOSTS is set", async () => {
    vi.stubEnv("SCROBBLER_ALLOW_PRIVATE_HOSTS", "yes");
    await scrobblerFetch(new URL("https://self.example/a"), {}, true);
    expect(fetchPublicUrl.mock.calls[0][1].allowPrivate).toBe(true);
  });
});

describe("joinUrl", () => {
  it("joins onto a root base", () => {
    expect(joinUrl("https://api.listenbrainz.org", "1/submit-listens").toString()).toBe(
      "https://api.listenbrainz.org/1/submit-listens",
    );
  });

  it("preserves a base path and collapses trailing and leading slashes", () => {
    expect(joinUrl("https://h.example/apis/lb///", "//1/x").toString()).toBe(
      "https://h.example/apis/lb/1/x",
    );
    expect(joinUrl("https://h.example/apis/lb", "1/x").toString()).toBe(
      "https://h.example/apis/lb/1/x",
    );
  });

  it("strips query and hash from the base", () => {
    const url = joinUrl("https://h.example/p/?token=abc#frag", "1/x");
    expect(url.toString()).toBe("https://h.example/p/1/x");
    expect(url.search).toBe("");
    expect(url.hash).toBe("");
  });

  it("throws on an invalid base", () => {
    expect(() => joinUrl("not a url", "x")).toThrow();
  });
});
