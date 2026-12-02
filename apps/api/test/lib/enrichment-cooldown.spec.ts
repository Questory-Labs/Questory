import { describe, expect, it } from "vitest";
import {
  ENRICHMENT_COOLDOWNS_MS,
  enrichmentCooldownUntil,
} from "../../src/lib/enrichment-cooldown";

const DAY = 24 * 60 * 60 * 1000;
const now = Date.UTC(2026, 11, 2);
const failed = (agoMs: number) => ({
  status: "failed",
  completedAt: new Date(now - agoMs),
  updatedAt: new Date(now - agoMs),
});
const completed = { status: "completed", completedAt: new Date(now - 90 * DAY), updatedAt: new Date(now - 90 * DAY) };

describe("enrichmentCooldownUntil", () => {
  it("allows retries until three consecutive failures", () => {
    expect(enrichmentCooldownUntil([failed(1000), failed(2000)], now)).toBeNull();
  });

  it("cools down for one day after the third consecutive failure", () => {
    expect(
      enrichmentCooldownUntil([failed(1000), failed(2000), failed(3000)], now),
    ).toEqual(new Date(now - 1000 + DAY));
  });

  it("allows a retry once the cooldown has elapsed", () => {
    expect(
      enrichmentCooldownUntil([failed(DAY + 1), failed(DAY + 2), failed(DAY + 3)], now),
    ).toBeNull();
  });

  it("escalates to one week, then thirty days, and stays at thirty days", () => {
    const rows = (n: number) => Array.from({ length: n }, (_, i) => failed(1000 + i));
    expect(enrichmentCooldownUntil(rows(4), now)).toEqual(new Date(now - 1000 + 7 * DAY));
    expect(enrichmentCooldownUntil(rows(5), now)).toEqual(new Date(now - 1000 + 30 * DAY));
    expect(enrichmentCooldownUntil(rows(6), now)).toEqual(
      new Date(now - 1000 + ENRICHMENT_COOLDOWNS_MS[2]),
    );
  });

  it("resets the streak at the last success and ignores pending rows", () => {
    expect(
      enrichmentCooldownUntil(
        [
          { status: "pending", completedAt: null, updatedAt: new Date(now) },
          failed(1000),
          failed(2000),
          completed,
          failed(3000),
        ],
        now,
      ),
    ).toBeNull();
  });

  it("falls back to updatedAt when a failed row has no completedAt", () => {
    const row = { status: "failed", completedAt: null, updatedAt: new Date(now - 1000) };
    expect(enrichmentCooldownUntil([row, row, row], now)).toEqual(new Date(now - 1000 + DAY));
  });
});
