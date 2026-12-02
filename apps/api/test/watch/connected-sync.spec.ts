import { describe, expect, it, vi } from "vitest";
import {
  WATCH_SYNC_BACKOFF_MS,
  WATCH_SYNC_MAX_RATE_LIMIT_HITS,
  classifySyncFailure,
  connectedUserBatches,
} from "../../src/watch/lib/connected-sync";
import { ProviderRateLimitError } from "../../src/lib/provider-rate-limit";

describe("classifySyncFailure", () => {
  it("pauses for Retry-After on 429 without spending an attempt", () => {
    const err = new ProviderRateLimitError("AniList", 30_000);
    expect(classifySyncFailure(err, 1, 0)).toEqual({
      kind: "rate-limit",
      delayMs: 30_000,
    });
  });

  it("falls back to normal retries once rate-limit pauses are exhausted", () => {
    const err = new ProviderRateLimitError("AniList", 30_000);
    expect(classifySyncFailure(err, 1, WATCH_SYNC_MAX_RATE_LIMIT_HITS)).toEqual({
      kind: "retry",
      delayMs: WATCH_SYNC_BACKOFF_MS,
    });
  });

  it("backs off exponentially and gives up after the last attempt", () => {
    const err = new Error("500");
    expect(classifySyncFailure(err, 1, 0)).toEqual({
      kind: "retry",
      delayMs: WATCH_SYNC_BACKOFF_MS,
    });
    expect(classifySyncFailure(err, 2, 0)).toEqual({
      kind: "retry",
      delayMs: WATCH_SYNC_BACKOFF_MS * 2,
    });
    expect(classifySyncFailure(err, 3, 0)).toEqual({ kind: "give-up" });
  });
});

describe("connectedUserBatches", () => {
  it("yields every connected user in pages of 100", async () => {
    const page = Array.from({ length: 100 }, (_, i) => ({
      id: `c${i}`,
      userId: `u${i}`,
    }));
    const findMany = vi
      .fn()
      .mockResolvedValueOnce(page)
      .mockResolvedValueOnce([{ id: "c100", userId: "no-steam-user" }]);

    const batches: string[][] = [];
    for await (const b of connectedUserBatches(
      { sourceConnection: { findMany } } as any,
      "anilist",
    )) {
      batches.push(b);
    }

    expect(batches.map((b) => b.length)).toEqual([100, 1]);
    expect(batches[1]).toEqual(["no-steam-user"]);
    expect(findMany.mock.calls[0][0]).toMatchObject({ where: { provider: "anilist" } });
    expect(findMany.mock.calls[1][0]).toMatchObject({ cursor: { id: "c99" }, skip: 1 });
  });
});
