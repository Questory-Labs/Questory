export const DB_TCP_KEEPALIVE_MS = 10_000;
export const DB_CONNECT_TIMEOUT_MS = 15_000;
export const DB_RETRY_DELAYS_MS = [5_000, 15_000];

const CONNECTION_ERROR_CODES = new Set(["P1001", "P1002", "P1008", "P1017"]);
const SOCKET_ERROR_CODES = new Set([
  "ECONNRESET",
  "ECONNREFUSED",
  "ETIMEDOUT",
  "EPIPE",
  "EHOSTUNREACH",
  "EHOSTDOWN",
  "ENETUNREACH",
  "ENETDOWN",
]);
const DRIVER_CONNECTION_MESSAGE =
  /^(Client has encountered a connection error and is not queryable|Client was closed and is not queryable|Connection terminated|timeout exceeded when trying to connect)/;
const SERVER_SHUTDOWN_MESSAGE = /Code: `(57P0[123]|08\d{3})`/;

export function pgPoolConfig(connectionString: string) {
  return {
    connectionString,
    keepAlive: true,
    keepAliveInitialDelayMillis: DB_TCP_KEEPALIVE_MS,
    connectionTimeoutMillis: DB_CONNECT_TIMEOUT_MS,
  };
}

export function isDbConnectionError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const { code, clientVersion } = err as Error & {
    code?: unknown;
    clientVersion?: unknown;
  };
  if (DRIVER_CONNECTION_MESSAGE.test(err.message)) return true;
  if (typeof code !== "string" || clientVersion === undefined) return false;
  if (CONNECTION_ERROR_CODES.has(code) || SOCKET_ERROR_CODES.has(code)) {
    return true;
  }
  return code === "P2039" && SERVER_SHUTDOWN_MESSAGE.test(err.message);
}

export async function withDbRetry<T>(
  run: () => Promise<T>,
  onRetry: (err: unknown, attempt: number, delayMs: number) => void,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await run();
    } catch (err) {
      const delayMs = DB_RETRY_DELAYS_MS[attempt];
      if (delayMs === undefined || !isDbConnectionError(err)) throw err;
      onRetry(err, attempt + 1, delayMs);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}
