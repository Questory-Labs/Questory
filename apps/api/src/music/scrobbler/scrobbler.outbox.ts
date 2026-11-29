import { Injectable, Logger } from "@nestjs/common";
import {
  SCROBBLER_CONNECT_PROVIDERS,
  SCROBBLER_PROVIDER_FLAGS,
  modeForwards,
} from "@questorylabs/shared";
import { CacheService } from "../../cache/cache.service";
import { FeatureFlagsService } from "../../features/feature-flags.service";
import { PrismaService } from "../../prisma/prisma.service";
import { ScrobblerConnections } from "./scrobbler.connections";
import {
  FORWARD_DRAIN_BATCH,
  FORWARD_DRAIN_BUDGET_MS,
  FORWARD_DRAIN_LOCK_KEY,
  FORWARD_DRAIN_LOCK_TTL_SECONDS,
  FORWARD_ERROR_MAX_LENGTH,
  FORWARD_MAX_ATTEMPTS,
  SCROBBLER_AUTH_FAILED,
  forwardBackoffMs,
} from "./scrobbler.constants";
import { ScrobbleTargets } from "./scrobbler.targets";
import {
  ScrobbleForwardError,
  type ForwardListen,
  type SourceConn,
} from "./scrobbler.types";

const FORWARD_MODES = ["forward", "both"];
const RETRY_LATER_MESSAGE = "scrobbler deferred listens (daily limit)";

type OutboxRow = {
  id: string;
  connectionId: string;
  payload: string;
  attempts: number;
};

function parsePayload(raw: string): ForwardListen | null {
  try {
    const value = JSON.parse(raw) as ForwardListen;
    return value && typeof value.artistName === "string" && typeof value.trackName === "string"
      ? value
      : null;
  } catch {
    return null;
  }
}

function errorMessage(err: unknown): string {
  return (err instanceof Error ? err.message : String(err)).slice(0, FORWARD_ERROR_MAX_LENGTH);
}

@Injectable()
export class ScrobbleOutboxDrain {
  private readonly logger = new Logger(ScrobbleOutboxDrain.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly connections: ScrobblerConnections,
    private readonly targets: ScrobbleTargets,
    private readonly cache: CacheService,
    private readonly flags: FeatureFlagsService,
  ) {}

  async drain(now = new Date()): Promise<number> {
    const providers = await this.enabledProviders();
    if (!providers.length) return 0;
    if (!(await this.cache.acquireLock(FORWARD_DRAIN_LOCK_KEY, FORWARD_DRAIN_LOCK_TTL_SECONDS))) return 0;
    try {
      const rows = await this.prisma.scrobbleOutbox.findMany({
        where: {
          nextAttemptAt: { lte: now },
          connection: {
            is: {
              provider: { in: providers },
              mode: { in: FORWARD_MODES },
              OR: [{ forwardError: null }, { forwardError: { not: SCROBBLER_AUTH_FAILED } }],
            },
          },
        },
        orderBy: { nextAttemptAt: "asc" },
        take: FORWARD_DRAIN_BATCH,
        select: { id: true, connectionId: true, payload: true, attempts: true },
      });
      const groups = new Map<string, OutboxRow[]>();
      for (const row of rows) {
        const list = groups.get(row.connectionId) ?? [];
        list.push(row);
        groups.set(row.connectionId, list);
      }
      let sent = 0;
      const deadline = Date.now() + FORWARD_DRAIN_BUDGET_MS;
      for (const [connectionId, group] of groups) {
        if (Date.now() > deadline) break;
        sent += await this.drainConnection(connectionId, group, now);
      }
      return sent;
    } finally {
      await this.cache.releaseLock(FORWARD_DRAIN_LOCK_KEY);
    }
  }

  private async drainConnection(
    connectionId: string,
    rows: OutboxRow[],
    now: Date,
  ): Promise<number> {
    const conn = await this.connections.byId(connectionId);
    if (!conn || !modeForwards(conn.mode)) return 0;
    const valid: Array<{ row: OutboxRow; listen: ForwardListen }> = [];
    const invalid: string[] = [];
    for (const row of rows) {
      const listen = parsePayload(row.payload);
      if (listen) valid.push({ row, listen });
      else invalid.push(row.id);
    }
    if (invalid.length) {
      await this.prisma.scrobbleOutbox.deleteMany({ where: { id: { in: invalid } } });
    }

    const size = this.targets.batchSize(conn.provider);
    let sent = 0;
    let errorRecorded = false;
    for (let i = 0; i < valid.length; i += size) {
      const chunk = valid.slice(i, i + size);
      let retry: Set<number>;
      try {
        retry = new Set((await this.targets.submit(conn, chunk.map((item) => item.listen))) ?? []);
      } catch (err) {
        errorRecorded = await this.fail(conn, chunk.map((item) => item.row), err, now);
        break;
      }
      const done = chunk.filter((_, j) => !retry.has(j));
      if (done.length) {
        await this.prisma.scrobbleOutbox.deleteMany({
          where: { id: { in: done.map((item) => item.row.id) } },
        });
        sent += done.length;
      }
      if (retry.size) {
        const deferred = chunk.filter((_, j) => retry.has(j)).map((item) => item.row);
        errorRecorded =
          (await this.fail(conn, deferred, new ScrobbleForwardError(RETRY_LATER_MESSAGE), now)) ||
          errorRecorded;
        break;
      }
    }
    if (sent > 0) {
      await this.connections.recordForward(
        conn,
        errorRecorded ? { lastForwardedAt: now } : { lastForwardedAt: now, forwardError: null },
      );
    }
    return sent;
  }

  private async fail(
    conn: SourceConn,
    rows: OutboxRow[],
    err: unknown,
    now: Date,
  ): Promise<boolean> {
    const message = errorMessage(err);
    if (err instanceof ScrobbleForwardError && err.authFailed) {
      await this.connections.recordForward(conn, { forwardError: SCROBBLER_AUTH_FAILED });
      return true;
    }
    this.logger.warn(`Forward to ${conn.provider} ${conn.userId} failed: ${message}`);

    const expired = rows.filter((row) => row.attempts + 1 >= FORWARD_MAX_ATTEMPTS);
    if (expired.length) {
      await this.prisma.scrobbleOutbox.deleteMany({
        where: { id: { in: expired.map((row) => row.id) } },
      });
      await this.connections.recordForward(conn, { forwardError: message });
    }

    const byAttempts = new Map<number, string[]>();
    for (const row of rows) {
      const attempts = row.attempts + 1;
      if (attempts >= FORWARD_MAX_ATTEMPTS) continue;
      const ids = byAttempts.get(attempts) ?? [];
      ids.push(row.id);
      byAttempts.set(attempts, ids);
    }
    for (const [attempts, ids] of byAttempts) {
      await this.prisma.scrobbleOutbox.updateMany({
        where: { id: { in: ids } },
        data: {
          attempts,
          lastError: message,
          nextAttemptAt: new Date(now.getTime() + forwardBackoffMs(attempts)),
        },
      });
    }
    return expired.length > 0;
  }

  private async enabledProviders(): Promise<string[]> {
    if (!(await this.flags.isDomainEnabled("music"))) return [];
    const enabled: string[] = [];
    for (const provider of SCROBBLER_CONNECT_PROVIDERS) {
      if (await this.flags.isSourceEnabled(SCROBBLER_PROVIDER_FLAGS[provider])) {
        enabled.push(provider);
      }
    }
    return enabled;
  }
}
