import { describe, expect, it } from "vitest";
import {
  ProviderRateLimitError,
  RATE_LIMIT_DEFAULT_MS,
  RATE_LIMIT_MAX_MS,
  parseRetryAfterMs,
  throwIfRateLimited,
} from "../../src/lib/provider-rate-limit";

describe("parseRetryAfterMs", () => {
  it("reads delta seconds", () => {
    expect(parseRetryAfterMs("42")).toBe(42_000);
  });

  it("reads an HTTP date", () => {
    const now = Date.parse("2026-12-02T10:00:00Z");
    expect(parseRetryAfterMs("Wed, 02 Dec 2026 10:01:00 GMT", now)).toBe(60_000);
  });

  it("defaults when missing or invalid and clamps to sane bounds", () => {
    expect(parseRetryAfterMs(null)).toBe(RATE_LIMIT_DEFAULT_MS);
    expect(parseRetryAfterMs("soon")).toBe(RATE_LIMIT_DEFAULT_MS);
    expect(parseRetryAfterMs("0")).toBe(1000);
    expect(parseRetryAfterMs("999999")).toBe(RATE_LIMIT_MAX_MS);
  });
});

describe("throwIfRateLimited", () => {
  it("throws a typed error only for 429", () => {
    expect(() => throwIfRateLimited(new Response("", { status: 500 }), "MAL")).not.toThrow();
    const res = new Response("", { status: 429, headers: { "Retry-After": "5" } });
    let caught: unknown;
    try {
      throwIfRateLimited(res, "MAL");
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(ProviderRateLimitError);
    expect((caught as ProviderRateLimitError).retryAfterMs).toBe(5000);
  });
});
