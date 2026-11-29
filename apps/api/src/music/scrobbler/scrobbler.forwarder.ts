import { Injectable, Logger } from "@nestjs/common";
import {
  SCROBBLER_PROVIDER_FLAGS,
  modeForwards,
  type ScrobblerConnectProvider,
} from "@questorylabs/shared";
import { FeatureFlagsService } from "../../features/feature-flags.service";
import { PrismaService } from "../../prisma/prisma.service";
import type { IncomingListenMeta } from "../catalog/catalog.service";
import { ScrobblerConnections } from "./scrobbler.connections";
import {
  FORWARD_ENQUEUE_CHUNK,
  scrobblerSubmissionClient,
} from "./scrobbler.constants";
import { ScrobbleTargets } from "./scrobbler.targets";
import type { ForwardListen } from "./scrobbler.types";

export type ForwardItem = { listenId: string; meta: IncomingListenMeta };
export type ForwardOrigin = { importSource?: string };

const IMPORT_ORIGINS: Record<string, ScrobblerConnectProvider> = {
  lastfm_json: "lastfm",
  listenbrainz_zip: "listenbrainz",
};

function isUniqueViolation(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: unknown }).code === "P2002";
}

export function toForwardListen(meta: IncomingListenMeta): ForwardListen {
  return {
    artistName: meta.artistName,
    trackName: meta.trackName,
    releaseName: meta.releaseName ?? null,
    listenedAt: Math.floor(meta.listenedAt.getTime() / 1000),
    durationMs: meta.durationMs ?? null,
    recordingMbid: meta.recordingMbid ?? null,
    releaseMbid: meta.releaseMbid ?? null,
    artistMbids: meta.artistMbids?.length ? meta.artistMbids : undefined,
  };
}

@Injectable()
export class ScrobbleForwarder {
  private readonly logger = new Logger(ScrobbleForwarder.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly connections: ScrobblerConnections,
    private readonly targets: ScrobbleTargets,
    private readonly flags: FeatureFlagsService,
  ) {}

  async enqueue(
    userId: string,
    items: ForwardItem[],
    origin: ForwardOrigin = {},
  ): Promise<number> {
    if (!items.length) return 0;
    const target = await this.activeTarget(userId);
    if (!target) return 0;
    if (origin.importSource && IMPORT_ORIGINS[origin.importSource] === target.provider) {
      return 0;
    }
    const own = scrobblerSubmissionClient(target.provider);
    const eligible = items.filter((item) => item.meta.submissionClient !== own);

    let queued = 0;
    for (let i = 0; i < eligible.length; i += FORWARD_ENQUEUE_CHUNK) {
      const chunk = eligible.slice(i, i + FORWARD_ENQUEUE_CHUNK);
      const existing = await this.prisma.scrobbleOutbox.findMany({
        where: {
          connectionId: target.id,
          dedupKey: { in: chunk.map((item) => item.listenId) },
        },
        select: { dedupKey: true },
      });
      const seen = new Set(existing.map((row) => row.dedupKey));
      const data = [];
      for (const item of chunk) {
        if (seen.has(item.listenId)) continue;
        seen.add(item.listenId);
        data.push({
          connectionId: target.id,
          dedupKey: item.listenId,
          payload: JSON.stringify(toForwardListen(item.meta)),
        });
      }
      if (!data.length) continue;
      queued += await this.insert(data);
    }
    return queued;
  }

  private async insert(
    data: { connectionId: string; dedupKey: string; payload: string }[],
  ): Promise<number> {
    try {
      const result = await this.prisma.scrobbleOutbox.createMany({ data });
      return result.count;
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
    }
    let count = 0;
    for (const row of data) {
      try {
        await this.prisma.scrobbleOutbox.create({ data: row });
        count += 1;
      } catch (err) {
        if (!isUniqueViolation(err)) throw err;
      }
    }
    return count;
  }

  buffer(userId: string, origin: ForwardOrigin = {}) {
    let pending: ForwardItem[] = [];
    const flush = async () => {
      if (!pending.length) return;
      const batch = pending;
      pending = [];
      try {
        await this.enqueue(userId, batch, origin);
      } catch (err) {
        this.logger.warn(
          `Scrobble forward queue failed: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    };
    return {
      push: async (item: ForwardItem) => {
        pending.push(item);
        if (pending.length >= FORWARD_ENQUEUE_CHUNK) await flush();
      },
      flush,
    };
  }

  async nowPlaying(userId: string, meta: IncomingListenMeta): Promise<void> {
    const target = await this.activeTarget(userId);
    if (!target || target.authFailed) return;
    if (meta.submissionClient === scrobblerSubmissionClient(target.provider)) return;
    const conn = await this.connections.byId(target.id);
    if (!conn || !modeForwards(conn.mode)) return;
    try {
      await this.targets.nowPlaying(conn, toForwardListen(meta));
    } catch (err) {
      this.logger.debug(
        `Forward now-playing to ${target.provider} failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  private async activeTarget(userId: string) {
    const target = await this.connections.forwardTarget(userId);
    if (!target) return null;
    const enabled =
      (await this.flags.isDomainEnabled("music")) &&
      (await this.flags.isSourceEnabled(SCROBBLER_PROVIDER_FLAGS[target.provider]));
    return enabled ? target : null;
  }
}
