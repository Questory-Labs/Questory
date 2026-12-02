const DAY_MS = 24 * 60 * 60 * 1000;

export const ENRICHMENT_FAILURE_THRESHOLD = 3;
export const ENRICHMENT_COOLDOWNS_MS = [DAY_MS, 7 * DAY_MS, 30 * DAY_MS] as const;
export const ENRICHMENT_HISTORY_TAKE =
  ENRICHMENT_FAILURE_THRESHOLD + ENRICHMENT_COOLDOWNS_MS.length;

export type EnrichmentJobHistoryRow = {
  status: string;
  completedAt: Date | null;
  updatedAt: Date;
};

export function enrichmentCooldownUntil(
  newestFirst: EnrichmentJobHistoryRow[],
  now = Date.now(),
): Date | null {
  let failures = 0;
  let lastFailureAt: Date | null = null;
  for (const row of newestFirst) {
    if (row.status === "completed") break;
    if (row.status !== "failed") continue;
    failures += 1;
    lastFailureAt ??= row.completedAt ?? row.updatedAt;
  }
  if (failures < ENRICHMENT_FAILURE_THRESHOLD || !lastFailureAt) return null;
  const step = Math.min(
    failures - ENRICHMENT_FAILURE_THRESHOLD,
    ENRICHMENT_COOLDOWNS_MS.length - 1,
  );
  const until = lastFailureAt.getTime() + ENRICHMENT_COOLDOWNS_MS[step];
  return until > now ? new Date(until) : null;
}
