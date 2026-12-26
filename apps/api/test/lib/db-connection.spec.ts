import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DB_RETRY_DELAYS_MS,
  isDbConnectionError,
  pgPoolConfig,
  withDbRetry,
} from "../../src/lib/db-connection";

const prismaError = (message: string, code?: string) =>
  Object.assign(new Error(message), { clientVersion: "7.9.1", code });

describe("isDbConnectionError", () => {
  it.each([
    prismaError("Client has encountered a connection error and is not queryable"),
    prismaError("Connection terminated unexpectedly"),
    prismaError("Connection terminated due to connection timeout"),
    prismaError("timeout exceeded when trying to connect"),
    prismaError("Can't reach database server at db:5432", "P1001"),
    prismaError("Server has closed the connection.", "P1017"),
    prismaError("write EPIPE", "EPIPE"),
    prismaError("Database error. Code: `57P01`. Message: `terminating connection`", "P2039"),
  ])("accepts $message", (err) => {
    expect(isDbConnectionError(err)).toBe(true);
  });

  it.each([
    prismaError("Unique constraint failed", "P2002"),
    prismaError("Database error. Code: `42703`. Message: `no column`", "P2039"),
    Object.assign(new Error("Steam reset"), { code: "ECONNRESET" }),
    new Error("Steam API 500"),
    "Connection terminated",
  ])("rejects %s", (err) => {
    expect(isDbConnectionError(err)).toBe(false);
  });
});

describe("pgPoolConfig", () => {
  it("enables keepalive and bounds connecting", () => {
    expect(pgPoolConfig("postgresql://db/app")).toEqual({
      connectionString: "postgresql://db/app",
      keepAlive: true,
      keepAliveInitialDelayMillis: 10_000,
      connectionTimeoutMillis: 15_000,
    });
  });
});

describe("withDbRetry", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("gives up after the configured retries", async () => {
    const lost = prismaError("Connection terminated unexpectedly");
    const run = vi.fn().mockRejectedValue(lost);
    const onRetry = vi.fn();
    const result = expect(withDbRetry(run, onRetry)).rejects.toBe(lost);
    await vi.runAllTimersAsync();
    await result;
    expect(run).toHaveBeenCalledTimes(DB_RETRY_DELAYS_MS.length + 1);
    expect(onRetry.mock.calls.map((c) => c[2])).toEqual(DB_RETRY_DELAYS_MS);
  });

  it("does not retry other errors", async () => {
    const run = vi.fn().mockRejectedValue(new Error("Steam API 500"));
    await expect(withDbRetry(run, vi.fn())).rejects.toThrow("Steam API 500");
    expect(run).toHaveBeenCalledTimes(1);
  });
});
