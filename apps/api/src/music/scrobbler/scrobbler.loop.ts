import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import type { Queue, Worker, Job } from "bullmq";
import {
  SCROBBLER_PROVIDER_FLAGS,
  STREAMING_PROVIDER_FLAGS,
  ScrobblerConnectProviderSchema,
  StreamingProviderSchema,
  modeForwards,
  modeImports,
} from "@questorylabs/shared";
import { CacheService } from "../../cache/cache.service";
import { isCronEnabled } from "../../cron/cron-enabled";
import { resolveSyncMode } from "../../lib/runtime-config";
import { CatalogService } from "../catalog/catalog.service";
import { EnrichmentService } from "../enrichment/enrichment.service";
import { PlayingNowService } from "../playing-now/playing-now.service";
import {
  LASTFM_MAX_RPS,
  LASTFM_QUEUE_CONCURRENCY,
  SCROBBLER_APPLY_LOCK_TTL_SECONDS,
  SCROBBLER_AUTH_FAILED,
  SCROBBLER_POLL_LOCK_MAX_SECONDS,
  SCROBBLER_TICK_MS,
  isScrobblerWorkerProcess,
  shouldRunScrobblerConsumer,
  scaledPollIntervalMs,
  scrobblerApplyLockKey,
  scrobblerJobId,
  scrobblerLockKey,
  type MusicScrobblerProviderId,
} from "./scrobbler.constants";
import { ScrobblerConnections } from "./scrobbler.connections";
import {
  createScrobblerQueue,
  createScrobblerWorker,
  type ScrobblerJobData,
} from "./scrobbler.queue";
import { SCROBBLE_SOURCES } from "./scrobbler.tokens";
import {
  ScrobblerSessionError,
  type ScrobbleObservation,
  type ScrobblePollResult,
  type ScrobbleSource,
  type SourceConn,
} from "./scrobbler.types";
import { FeatureFlagsService } from "../../features/feature-flags.service";
import { ScrobbleForwarder } from "./scrobbler.forwarder";
import { ScrobbleOutboxDrain } from "./scrobbler.outbox";

class Semaphore {
  private active = 0;
  private readonly waiters: Array<() => void> = [];

  constructor(private readonly max: number) {}

  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.active >= this.max) {
      await new Promise<void>((resolve) => this.waiters.push(resolve));
    }
    this.active += 1;
    try {
      return await fn();
    } finally {
      this.active -= 1;
      const next = this.waiters.shift();
      if (next) next();
    }
  }
}

function playingFingerprint(obs: ScrobbleObservation): string {
  const { artistName, trackName } = obs.meta;
  return `${obs.kind}:${artistName}:${trackName}`;
}

function isDuplicateJobError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  return /already exists|already in|duplicate/i.test(message);
}

@Injectable()
export class ScrobblerLoop implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ScrobblerLoop.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private ticking = false;
  private readonly nextDue = new Map<string, number>();
  private readonly playingFp = new Map<string, string>();
  private readonly semaphore = new Semaphore(LASTFM_QUEUE_CONCURRENCY);
  private readonly sourcesById: Map<string, ScrobbleSource>;
  private queue: Queue<ScrobblerJobData> | null = null;
  private worker: Worker<ScrobblerJobData> | null = null;

  constructor(
    @Inject(SCROBBLE_SOURCES) sources: ScrobbleSource[],
    private readonly connections: ScrobblerConnections,
    private readonly catalog: CatalogService,
    private readonly playingNow: PlayingNowService,
    private readonly enrichment: EnrichmentService,
    private readonly cache: CacheService,
    private readonly flags: FeatureFlagsService,
    private readonly outbox: ScrobbleOutboxDrain,
    private readonly forwarder: ScrobbleForwarder,
  ) {
    this.sourcesById = new Map(
      sources.filter((source) => source.isConfigured()).map((s) => [s.id, s]),
    );
  }

  async onModuleInit() {
    if (this.sourcesById.size === 0) {
      this.logger.log("Scrobbler idle — no configured sources");
      return;
    }

    const queueMode = resolveSyncMode() === "queue";
    const workerProc = isScrobblerWorkerProcess();

    if (queueMode) {
      const redisUrl = (process.env.REDIS_URL || "").trim();
      this.queue = createScrobblerQueue(redisUrl);
      this.queue.on("error", (err) => {
        this.logger.warn(`Scrobbler queue Redis error: ${err.message}`);
      });
      if (!shouldRunScrobblerConsumer()) {
        this.logger.log(
          "Scrobbler HTTP process queues polls to music-scrobble (SCROBBLER_IN_API=false; run PROCESS_ROLE=scrobbler worker)",
        );
        return;
      }
      this.worker = createScrobblerWorker(redisUrl, (job) => this.processJob(job));
      this.worker.on("error", (err) => {
        this.logger.warn(`Scrobbler worker Redis error: ${err.message}`);
      });
      this.worker.on("failed", (job, err) => {
        this.logger.error(`Scrobbler job ${job?.id} failed: ${err.message}`);
      });
      if (!isCronEnabled()) {
        this.logger.log(
          "Scrobbler worker consuming jobs (scheduler off — CRON_ENABLED=false)",
        );
        return;
      }
      this.startTimer();
      void this.tick().catch((err) =>
        this.logger.error(
          `Scrobbler first tick failed: ${err instanceof Error ? err.message : String(err)}`,
        ),
      );
      this.logger.log(
        `Scrobbler worker started ${workerProc ? "(dedicated process)" : "(in API process)"} (${[...this.sourcesById.keys()].join(", ")}, concurrency=${LASTFM_QUEUE_CONCURRENCY}, cap=${LASTFM_MAX_RPS}/s)`,
      );
      return;
    }

    if (workerProc) {
      this.logger.log("Inline sync — scrobbler worker not used (API process polls)");
      return;
    }
    if (!isCronEnabled()) {
      this.logger.log("Scrobbler loop disabled (CRON_ENABLED=false)");
      return;
    }
    this.startTimer();
    void this.tick().catch((err) =>
      this.logger.error(
        `Scrobbler first tick failed: ${err instanceof Error ? err.message : String(err)}`,
      ),
    );
    this.logger.log(
      `Scrobbler inline loop started (${[...this.sourcesById.keys()].join(", ")})`,
    );
  }

  async onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.worker) await this.worker.close();
    if (this.queue) await this.queue.close();
  }

  async tick(): Promise<void> {
    if (this.ticking) return;
    if (!(await this.flags.isDomainEnabled("music"))) return;
    this.ticking = true;
    try {
      const conns = await this.connections.listActive();
      const now = Date.now();
      const byProvider = new Map<string, SourceConn[]>();
      for (const conn of conns) {
        if (!modeImports(conn.mode)) continue;
        const list = byProvider.get(conn.provider) ?? [];
        list.push(conn);
        byProvider.set(conn.provider, list);
      }
      const work: Array<Promise<unknown>> = [this.drainOutbox()];
      for (const [provider, rows] of byProvider) {
        const source = this.sourcesById.get(provider);
        if (!source || !(await this.providerEnabled(provider))) continue;
        const interval = scaledPollIntervalMs(
          rows.length,
          source.pollIntervalMs,
          source.maxRps,
        );
        for (const conn of rows) {
          work.push(this.dispatchIfDue(conn, source, interval, now));
        }
      }
      await Promise.all(work);
    } finally {
      this.ticking = false;
    }
  }

  async pollNow(userId: string, provider: MusicScrobblerProviderId): Promise<void> {
    if (!(await this.flags.isDomainEnabled("music"))) return;
    if (!(await this.providerEnabled(provider))) return;
    const source = this.sourcesById.get(provider);
    if (!source) return;
    const conn = await this.connections.get(userId, provider);
    if (!conn || !modeImports(conn.mode)) return;
    await this.dispatch(conn, source);
  }

  private async providerEnabled(provider: string): Promise<boolean> {
    const streaming = StreamingProviderSchema.safeParse(provider);
    if (streaming.success) {
      return this.flags.isSourceEnabled(STREAMING_PROVIDER_FLAGS[streaming.data]);
    }
    const parsed = ScrobblerConnectProviderSchema.safeParse(provider);
    if (!parsed.success) return false;
    return this.flags.isSourceEnabled(SCROBBLER_PROVIDER_FLAGS[parsed.data]);
  }

  private async drainOutbox(): Promise<void> {
    try {
      await this.outbox.drain();
    } catch (err) {
      this.logger.warn(
        `Scrobble outbox drain failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  private startTimer() {
    this.timer = setInterval(() => {
      void this.tick().catch((err) =>
        this.logger.error(
          `Scrobbler tick failed: ${err instanceof Error ? err.message : String(err)}`,
        ),
      );
    }, SCROBBLER_TICK_MS);
    this.timer.unref?.();
  }

  private dueKey(conn: SourceConn) {
    return `${conn.userId}:${conn.provider}`;
  }

  private async dispatchIfDue(
    conn: SourceConn,
    source: ScrobbleSource,
    intervalMs: number,
    now: number,
  ): Promise<void> {
    const key = this.dueKey(conn);
    let due = this.nextDue.get(key);
    if (due == null) {
      due = now;
      this.nextDue.set(key, due);
    }
    if (now < due) return;
    await this.dispatch(conn, source);
    this.nextDue.set(key, Date.now() + intervalMs);
  }

  private async dispatch(conn: SourceConn, source: ScrobbleSource): Promise<void> {
    if (this.queue) {
      await this.enqueue(conn);
      return;
    }
    await this.semaphore.run(() => this.pollOne(conn, source));
  }

  private async enqueue(conn: SourceConn): Promise<void> {
    if (!this.queue) return;
    try {
      await this.queue.add(
        "poll",
        {
          userId: conn.userId,
          provider: conn.provider as MusicScrobblerProviderId,
        },
        {
          jobId: scrobblerJobId(conn.provider, conn.userId),
          removeOnComplete: true,
          removeOnFail: true,
        },
      );
    } catch (err) {
      if (!isDuplicateJobError(err)) throw err;
    }
  }

  private async processJob(job: Job<ScrobblerJobData>): Promise<void> {
    const source = this.sourcesById.get(job.data.provider);
    if (!source) return;
    const conn = await this.connections.get(job.data.userId, job.data.provider);
    if (!conn || !modeImports(conn.mode)) return;
    await this.pollOne(conn, source);
  }

  private async pollOne(conn: SourceConn, source: ScrobbleSource): Promise<void> {
    const lockTtl = Math.min(
      SCROBBLER_POLL_LOCK_MAX_SECONDS,
      Math.max(15, Math.ceil(source.pollIntervalMs / 1000)),
    );
    const locked = await this.cache.acquireLock(
      scrobblerLockKey(conn.provider, conn.userId),
      lockTtl,
    );
    if (!locked) return;

    try {
      const session = await source.ensureSession(conn);
      const result = await source.poll(session);
      if (result.authFailed) {
        await this.connections.updatePoll(
          conn.id,
          { lastError: SCROBBLER_AUTH_FAILED },
          session.accessToken,
        );
        return;
      }
      if (!(await this.ingest(session, result))) return;
      await this.connections.updatePoll(
        conn.id,
        {
          syncCursor: result.nextCursor ?? conn.syncCursor,
          lastSyncedAt: new Date(),
          lastError: result.error ?? null,
        },
        session.accessToken,
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (err instanceof ScrobblerSessionError) {
        await this.connections.updatePoll(
          conn.id,
          { lastError: SCROBBLER_AUTH_FAILED },
          err.accessToken,
        );
      }
      this.logger.warn(
        `Scrobbler ${conn.provider} ${conn.userId}: ${message}`,
      );
    }
  }

  private async ingest(conn: SourceConn, result: ScrobblePollResult): Promise<boolean> {
    const unknown = result.playingNowUnknown === true;
    if (!result.observations.some((obs) => obs.kind === "listen")) {
      await this.apply(conn, result.observations, unknown);
      return true;
    }
    const key = scrobblerApplyLockKey(conn.userId);
    if (!(await this.cache.acquireLock(key, SCROBBLER_APPLY_LOCK_TTL_SECONDS))) return false;
    try {
      const fresh = await this.withoutEchoes(conn, result.observations);
      await this.apply(conn, await this.withoutCrossSource(conn, fresh), unknown);
      return true;
    } finally {
      await this.cache.releaseLock(key);
    }
  }

  private async withoutCrossSource(
    conn: SourceConn,
    observations: ScrobbleObservation[],
  ): Promise<ScrobbleObservation[]> {
    const listens = observations.filter((obs) => obs.kind === "listen");
    if (!listens.length) return observations;
    const duplicates = await this.connections.crossSourceDuplicates(
      conn.userId,
      conn.provider,
      listens.map((obs) => obs.meta),
    );
    if (!duplicates.size) return observations;
    const dropped = new Set<ScrobbleObservation>(listens.filter((_, i) => duplicates.has(i)));
    return observations.filter((obs) => !dropped.has(obs));
  }

  private async withoutEchoes(
    conn: SourceConn,
    observations: ScrobbleObservation[],
  ): Promise<ScrobbleObservation[]> {
    const forwarding = modeForwards(conn.mode);
    const candidate = (obs: ScrobbleObservation) =>
      obs.kind === "listen" && (forwarding || obs.forwardedMarker === true);
    const candidates = observations.filter(candidate);
    if (!candidates.length) return observations;
    const echoes = await this.connections.forwardedEchoes(
      conn.userId,
      conn.provider,
      candidates.map((obs) => obs.meta),
    );
    if (!echoes.size) return observations;
    const dropped = new Set(candidates.filter((_, i) => echoes.has(i)));
    return observations.filter((obs) => !dropped.has(obs));
  }

  private async apply(
    conn: SourceConn,
    observations: ScrobbleObservation[],
    playingNowUnknown = false,
  ): Promise<void> {
    const { userId } = conn;
    const forward =
      StreamingProviderSchema.safeParse(conn.provider).success && modeForwards(conn.mode)
        ? this.forwarder.buffer(userId)
        : null;
    let hadListen = false;
    let playing: ScrobbleObservation | undefined;
    for (const obs of observations) {
      if (obs.kind === "listen") {
        const result = await this.catalog.upsertListen(userId, obs.meta);
        void this.enrichment.enqueueTrack(result.track.id);
        hadListen = true;
        if (forward && result.created) {
          await forward.push({ listenId: result.listen.id, meta: result.meta });
        }
      } else {
        playing = obs;
      }
    }

    await forward?.flush();

    const fpKey = userId;
    if (playing) {
      const fp = playingFingerprint(playing);
      if (this.playingFp.get(fpKey) !== fp) {
        await this.playingNow.submit(userId, playing.meta);
        this.playingFp.set(fpKey, fp);
      }
    } else if (!playingNowUnknown && (hadListen || this.playingFp.has(fpKey))) {
      await this.playingNow.clear(userId);
      this.playingFp.delete(fpKey);
    }
  }
}
