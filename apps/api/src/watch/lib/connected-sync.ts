import type { PrismaService } from "../../prisma/prisma.service";
import { ProviderRateLimitError } from "../../lib/provider-rate-limit";
import type { AnilistService } from "../anilist/anilist.service";
import type { BangumiService } from "../bangumi/bangumi.service";
import type { KitsuService } from "../kitsu/kitsu.service";
import type { MalService } from "../mal/mal.service";
import type { ShikimoriService } from "../shikimori/shikimori.service";
import type { TraktService } from "../trakt/trakt.service";

export const WATCH_SYNC_PROVIDERS = [
  "trakt",
  "anilist",
  "mal",
  "kitsu",
  "bangumi",
  "shikimori",
] as const;

export type WatchSyncProvider = (typeof WATCH_SYNC_PROVIDERS)[number];

export type ProviderSyncRunner = {
  run: (userId: string) => Promise<unknown>;
  isSyncing: (userId: string) => boolean;
};

export type WatchSyncRunners = Record<WatchSyncProvider, ProviderSyncRunner>;

type ListService = {
  syncList: (userId?: string) => Promise<unknown>;
  isSyncing: (userId: string) => boolean;
};

const listRunner = (service: ListService): ProviderSyncRunner => ({
  run: (userId) => service.syncList(userId),
  isSyncing: (userId) => service.isSyncing(userId),
});

export function watchSyncRunners(services: {
  trakt: TraktService;
  anilist: AnilistService;
  mal: MalService;
  kitsu: KitsuService;
  bangumi: BangumiService;
  shikimori: ShikimoriService;
}): WatchSyncRunners {
  return {
    trakt: {
      run: (userId) => services.trakt.syncHistory(userId),
      isSyncing: (userId) => services.trakt.isSyncing(userId),
    },
    anilist: listRunner(services.anilist),
    mal: listRunner(services.mal),
    kitsu: listRunner(services.kitsu),
    bangumi: listRunner(services.bangumi),
    shikimori: listRunner(services.shikimori),
  };
}

export const WATCH_SYNC_BATCH_SIZE = 100;
export const WATCH_SYNC_ATTEMPTS = 3;
export const WATCH_SYNC_BACKOFF_MS = 60_000;
export const WATCH_SYNC_MAX_RATE_LIMIT_HITS = 5;
export const WATCH_SYNC_DEFAULT_CONCURRENCY = 2;
export const WATCH_SYNC_CRON_PRIORITY = 10;

export function watchSyncConcurrency(): number {
  const n = Number((process.env.WATCH_SYNC_CONCURRENCY || "").trim());
  return Number.isInteger(n) && n > 0 && n <= 20 ? n : WATCH_SYNC_DEFAULT_CONCURRENCY;
}

export type SyncFailureAction =
  | { kind: "rate-limit"; delayMs: number }
  | { kind: "retry"; delayMs: number }
  | { kind: "give-up" };

export function classifySyncFailure(
  err: unknown,
  attemptsMade: number,
  rateLimitHits: number,
): SyncFailureAction {
  if (
    err instanceof ProviderRateLimitError &&
    rateLimitHits < WATCH_SYNC_MAX_RATE_LIMIT_HITS
  ) {
    return { kind: "rate-limit", delayMs: err.retryAfterMs };
  }
  if (attemptsMade < WATCH_SYNC_ATTEMPTS) {
    return {
      kind: "retry",
      delayMs: WATCH_SYNC_BACKOFF_MS * 2 ** (attemptsMade - 1),
    };
  }
  return { kind: "give-up" };
}

export async function* connectedUserBatches(
  prisma: PrismaService,
  provider: WatchSyncProvider,
): AsyncGenerator<string[]> {
  let cursor: string | undefined;
  for (;;) {
    const rows = await prisma.sourceConnection.findMany({
      where: { provider },
      select: { id: true, userId: true },
      orderBy: { id: "asc" },
      take: WATCH_SYNC_BATCH_SIZE,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    if (rows.length > 0) yield rows.map((r) => r.userId);
    if (rows.length < WATCH_SYNC_BATCH_SIZE) return;
    cursor = rows[rows.length - 1].id;
  }
}
