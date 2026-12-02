export const RATE_LIMIT_DEFAULT_MS = 60_000;
export const RATE_LIMIT_MAX_MS = 15 * 60_000;

export class ProviderRateLimitError extends Error {
  constructor(
    readonly provider: string,
    readonly retryAfterMs: number,
  ) {
    super(`${provider} rate limited (429), retry in ${Math.ceil(retryAfterMs / 1000)}s`);
    this.name = "ProviderRateLimitError";
  }
}

export function parseRetryAfterMs(
  value: string | null | undefined,
  now = Date.now(),
): number {
  const raw = value?.trim();
  if (!raw) return RATE_LIMIT_DEFAULT_MS;
  let ms: number;
  if (/^\d+(\.\d+)?$/.test(raw)) {
    ms = Number(raw) * 1000;
  } else {
    const at = Date.parse(raw);
    ms = Number.isNaN(at) ? RATE_LIMIT_DEFAULT_MS : at - now;
  }
  return Math.min(RATE_LIMIT_MAX_MS, Math.max(1000, Math.ceil(ms)));
}

export function throwIfRateLimited(res: Response, provider: string): void {
  if (res.status !== 429) return;
  throw new ProviderRateLimitError(
    provider,
    parseRetryAfterMs(res.headers.get("retry-after")),
  );
}
