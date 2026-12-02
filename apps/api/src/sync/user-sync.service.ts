import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";
import { PrismaService } from "../prisma/prisma.service";
import { CacheService } from "../cache/cache.service";
import { AccountsService } from "../accounts/accounts.service";
import { WATCH_CRON_SYNC, type WatchCronSync } from "../cron/watch-cron.token";
import {
  MUSIC_SCROBBLER_PROVIDERS,
  type MusicScrobblerProviderId,
} from "../music/scrobbler/scrobbler.constants";
import { ScrobblerLoop } from "../music/scrobbler/scrobbler.loop";
import { WATCH_SYNC_PROVIDERS } from "../watch/lib/connected-sync";
import { SyncService } from "./sync.service";
import {
  USER_SYNC_ACTIVE_WINDOW_MS,
  USER_SYNC_COOLDOWN_SEC,
} from "./user-sync.constants";

@Injectable()
export class UserSyncService {
  private readonly logger = new Logger(UserSyncService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
    private readonly accounts: AccountsService,
    private readonly sync: SyncService,
    private readonly moduleRef: ModuleRef,
  ) {}

  async request(userId: string): Promise<{ queued: true }> {
    const [steamId, musicProviders] = await Promise.all([
      this.accounts.getSteamId(userId),
      this.musicProviders(userId),
    ]);
    const watch = this.optional<WatchCronSync>(WATCH_CRON_SYNC);
    const hasWatch = watch ? await this.hasWatchConnection(userId) : false;
    if (!steamId && !hasWatch && musicProviders.length === 0) {
      throw new BadRequestException(
        "Link Steam or connect a Watch, Read or Music source before syncing",
      );
    }
    const steamBusy = steamId
      ? Boolean(
          await this.prisma.syncJob.findFirst({
            where: {
              userId,
              status: { in: ["pending", "running"] },
              createdAt: { gte: new Date(Date.now() - USER_SYNC_ACTIVE_WINDOW_MS) },
            },
            select: { id: true },
          }),
        )
      : false;
    if (steamBusy && !hasWatch && musicProviders.length === 0) {
      throw new ConflictException("A sync is already running");
    }

    const key = `sync:user:cooldown:${userId}`;
    const untilKey = `${key}:until`;
    const acquired = await this.cache.acquireLock(key, USER_SYNC_COOLDOWN_SEC);
    if (!acquired) {
      const until = Number(await this.cache.getString(untilKey));
      const retryAfterSec = Number.isFinite(until)
        ? Math.max(1, Math.ceil((until - Date.now()) / 1000))
        : USER_SYNC_COOLDOWN_SEC;
      throw new HttpException(
        {
          statusCode: 429,
          message: "Sync was requested recently, try again later",
          retryAfterSec: Math.min(retryAfterSec, USER_SYNC_COOLDOWN_SEC),
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    await this.cache.setString(
      untilKey,
      String(Date.now() + USER_SYNC_COOLDOWN_SEC * 1000),
      USER_SYNC_COOLDOWN_SEC,
    );

    try {
      if (steamId && !steamBusy) {
        await this.sync.enqueueAll(userId, steamId, { force: true });
      }
      if (hasWatch && watch) {
        await watch.startUserSync(userId);
      }
    } catch (err) {
      await this.cache.releaseLock(key);
      await this.cache.del(untilKey);
      throw err;
    }
    this.startMusicPolls(userId, musicProviders);
    return { queued: true };
  }

  private optional<T>(token: string | symbol | (new (...args: never[]) => T)) {
    try {
      return this.moduleRef.get<T>(token as never, { strict: false });
    } catch {
      return null;
    }
  }

  private async hasWatchConnection(userId: string) {
    const count = await this.prisma.sourceConnection.count({
      where: { userId, provider: { in: [...WATCH_SYNC_PROVIDERS] } },
    });
    return count > 0;
  }

  private async musicProviders(userId: string) {
    const rows = await this.prisma.sourceConnection.findMany({
      where: { userId, provider: { in: [...MUSIC_SCROBBLER_PROVIDERS] } },
      select: { provider: true },
    });
    return rows.map((r) => r.provider as MusicScrobblerProviderId);
  }

  private startMusicPolls(userId: string, providers: MusicScrobblerProviderId[]) {
    if (providers.length === 0) return;
    const loop = this.optional<ScrobblerLoop>(ScrobblerLoop);
    if (!loop) return;
    for (const provider of providers) {
      void loop.pollNow(userId, provider).catch((err) =>
        this.logger.warn(
          `${provider} poll failed for user ${userId}: ${err instanceof Error ? err.message : err}`,
        ),
      );
    }
  }
}
