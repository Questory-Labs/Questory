import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { Queue, UnrecoverableError, Worker, type Job } from "bullmq";
import { PrismaService } from "../../prisma/prisma.service";
import { bullmqConnection } from "../../lib/redis-connection";
import { resolveSyncMode } from "../../lib/runtime-config";
import { AnilistService } from "../anilist/anilist.service";
import { BangumiService } from "../bangumi/bangumi.service";
import { KitsuService } from "../kitsu/kitsu.service";
import { MalService } from "../mal/mal.service";
import { ShikimoriService } from "../shikimori/shikimori.service";
import { TraktService } from "../trakt/trakt.service";
import {
  WATCH_SYNC_ATTEMPTS,
  WATCH_SYNC_BACKOFF_MS,
  WATCH_SYNC_CRON_PRIORITY,
  WATCH_SYNC_PROVIDERS,
  classifySyncFailure,
  connectedUserBatches,
  watchSyncConcurrency,
  watchSyncRunners,
  type WatchSyncProvider,
  type WatchSyncRunners,
} from "../lib/connected-sync";
import { InlineSyncQueue } from "./inline-sync-queue";

export type WatchSyncJobData = { userId: string; rateLimitHits?: number };

export const WATCH_SYNC_WORKER_LIMITER = { max: 1000, duration: 1000 };

type Lane = {
  queue?: Queue<WatchSyncJobData>;
  worker?: Worker<WatchSyncJobData>;
  inline?: InlineSyncQueue;
};

const errMessage = (err: unknown) =>
  err instanceof Error ? err.message : String(err);

@Injectable()
export class WatchSyncQueue implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WatchSyncQueue.name);
  private readonly runners: WatchSyncRunners;
  private readonly lanes = new Map<WatchSyncProvider, Lane>();

  constructor(
    private readonly prisma: PrismaService,
    trakt: TraktService,
    anilist: AnilistService,
    mal: MalService,
    kitsu: KitsuService,
    bangumi: BangumiService,
    shikimori: ShikimoriService,
  ) {
    this.runners = watchSyncRunners({
      trakt,
      anilist,
      mal,
      kitsu,
      bangumi,
      shikimori,
    });
  }

  async onModuleInit() {
    const concurrency = watchSyncConcurrency();
    if (resolveSyncMode() === "queue") {
      try {
        const connection = bullmqConnection(process.env.REDIS_URL!.trim());
        for (const provider of WATCH_SYNC_PROVIDERS) {
          this.lanes.set(provider, this.createBullLane(provider, connection, concurrency));
        }
        await Promise.all(
          [...this.lanes.values()].map((lane) => lane.queue!.waitUntilReady()),
        );
        this.logger.log(`Watch sync via BullMQ (concurrency=${concurrency}/provider)`);
        return;
      } catch (err) {
        this.logger.warn(`Watch sync BullMQ unavailable, using inline queue: ${errMessage(err)}`);
        await this.closeLanes();
      }
    }
    for (const provider of WATCH_SYNC_PROVIDERS) {
      this.lanes.set(provider, {
        inline: new InlineSyncQueue(
          concurrency,
          (userId) => this.runOnce(provider, userId),
          (userId, err) =>
            this.logger.warn(`${provider} sync gave up for user ${userId}: ${errMessage(err)}`),
        ),
      });
    }
    this.logger.log(`Watch sync via inline queue (concurrency=${concurrency}/provider)`);
  }

  async onModuleDestroy() {
    await this.closeLanes();
  }

  async enqueueConnected(provider: WatchSyncProvider) {
    let users = 0;
    for await (const batch of connectedUserBatches(this.prisma, provider)) {
      users += batch.length;
      await this.add(provider, batch, WATCH_SYNC_CRON_PRIORITY);
    }
    return { provider, users };
  }

  async enqueueUser(userId: string): Promise<WatchSyncProvider[]> {
    const rows = await this.prisma.sourceConnection.findMany({
      where: { userId, provider: { in: [...WATCH_SYNC_PROVIDERS] } },
      select: { provider: true },
    });
    const providers = rows.map((r) => r.provider as WatchSyncProvider);
    for (const provider of providers) {
      await this.add(provider, [userId]);
    }
    return providers;
  }

  private async add(provider: WatchSyncProvider, userIds: string[], priority?: number) {
    const lane = this.lanes.get(provider);
    if (!lane) throw new Error("Watch sync queue not initialized");
    if (lane.inline) {
      for (const userId of userIds) lane.inline.add(userId, priority === undefined);
      return;
    }
    if (priority === undefined) {
      await this.promoteExisting(lane.queue!, provider, userIds);
    }
    await lane.queue!.addBulk(
      userIds.map((userId) => ({
        name: "sync",
        data: { userId },
        opts: {
          jobId: `${provider}-${userId}`,
          ...(priority === undefined ? {} : { priority }),
          attempts: WATCH_SYNC_ATTEMPTS,
          backoff: { type: "exponential", delay: WATCH_SYNC_BACKOFF_MS },
          removeOnComplete: true,
          removeOnFail: true,
        },
      })),
    );
  }

  private async promoteExisting(
    queue: Queue<WatchSyncJobData>,
    provider: WatchSyncProvider,
    userIds: string[],
  ) {
    for (const userId of userIds) {
      const job = await queue.getJob(`${provider}-${userId}`);
      if (!job) continue;
      const state = await job.getState();
      if (state === "delayed") await job.promote();
      if ((state === "delayed" || state === "prioritized") && job.priority > 0) {
        await job.changePriority({ priority: 0 });
      }
    }
  }

  private async runOnce(provider: WatchSyncProvider, userId: string) {
    const runner = this.runners[provider];
    if (runner.isSyncing(userId)) return;
    const conn = await this.prisma.sourceConnection.findUnique({
      where: { userId_provider: { userId, provider } },
      select: { id: true },
    });
    if (!conn) return;
    await runner.run(userId);
  }

  private createBullLane(
    provider: WatchSyncProvider,
    connection: ReturnType<typeof bullmqConnection>,
    concurrency: number,
  ): Lane {
    const name = `watch-sync-${provider}`;
    const queue = new Queue<WatchSyncJobData>(name, { connection });
    const worker: Worker<WatchSyncJobData> = new Worker<WatchSyncJobData>(
      name,
      (job) => this.processJob(provider, job, worker),
      { connection, concurrency, limiter: WATCH_SYNC_WORKER_LIMITER },
    );
    queue.on("error", (err) => this.logger.warn(`${name} queue Redis error: ${err.message}`));
    worker.on("error", (err) => this.logger.warn(`${name} worker Redis error: ${err.message}`));
    worker.on("failed", (job, err) =>
      this.logger.warn(
        `${provider} sync failed for user ${job?.data.userId} (attempt ${job?.attemptsMade}): ${err.message}`,
      ),
    );
    return { queue, worker };
  }

  async processJob(
    provider: WatchSyncProvider,
    job: Job<WatchSyncJobData>,
    worker: Pick<Worker, "rateLimit">,
  ) {
    try {
      await this.runOnce(provider, job.data.userId);
    } catch (err) {
      const hits = job.data.rateLimitHits ?? 0;
      const action = classifySyncFailure(err, job.attemptsMade + 1, hits);
      if (action.kind === "rate-limit") {
        await job.updateData({ ...job.data, rateLimitHits: hits + 1 });
        await worker.rateLimit(action.delayMs);
        throw Worker.RateLimitError();
      }
      if (action.kind === "give-up") throw new UnrecoverableError(errMessage(err));
      throw err;
    }
  }

  private async closeLanes() {
    for (const lane of this.lanes.values()) {
      lane.inline?.close();
      await lane.worker?.close().catch(() => undefined);
      await lane.queue?.close().catch(() => undefined);
    }
    this.lanes.clear();
  }
}
