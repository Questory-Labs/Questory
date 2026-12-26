import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  SCROBBLER_CONNECT_PROVIDERS,
  SCROBBLER_PROVIDER_LABELS,
  STREAMING_PROVIDERS,
  STREAMING_PROVIDER_LABELS,
  modeForwards,
  type ScrobblerConnectProvider,
  type ScrobblerConnectionStatus,
  type ScrobblerMode,
  type StreamingConnectionStatus,
  type StreamingProvider,
} from "@questorylabs/shared";
import { CacheService } from "../../cache/cache.service";
import { PrismaService } from "../../prisma/prisma.service";
import {
  CROSS_SOURCE_DEFAULT_DURATION_MS,
  CROSS_SOURCE_MAX_DURATION_MS,
  CROSS_SOURCE_QUERY_CHUNK,
  CROSS_SOURCE_SLACK_MS,
  LASTFM_PROVIDER,
  MUSIC_SCROBBLER_PROVIDERS,
  SCROBBLER_AUTH_FAILED,
  SCROBBLER_CONNECTION_CACHE_TTL_SECONDS,
  SCROBBLER_NATIVE_CACHE_TTL_SECONDS,
  FORWARD_TARGET_CACHE_TTL_SECONDS,
  forwardTargetCacheKey,
  nativeCacheKey,
  scrobblerSubmissionClient,
  type MusicScrobblerProviderId,
} from "./scrobbler.constants";
import { decryptSecret, encryptSecret } from "./scrobbler-crypto";
import type { SourceConn } from "./scrobbler.types";
import {
  decodeSpotifyCredentials,
  type CustomCredentials,
  type SpotifyCredentials,
} from "./scrobbler-endpoints";
import { isLastFmConfigured } from "../lib/runtime-config";
import { normalizeName } from "../lib/tokens";

const LIST_CACHE_KEY = "scrobbler:connections";
const CONNECT_PROVIDERS: string[] = [...SCROBBLER_CONNECT_PROVIDERS];
const STREAMING: string[] = [...STREAMING_PROVIDERS];
const SLOTS = [CONNECT_PROVIDERS, STREAMING];
const SLOT_LABELS: Record<string, string> = {
  ...SCROBBLER_PROVIDER_LABELS,
  ...STREAMING_PROVIDER_LABELS,
};
const IMPORT_MODES = ["import", "both"];

export type ForwardTarget = {
  id: string;
  provider: ScrobblerConnectProvider;
  authFailed?: boolean;
};

export type EchoCandidate = {
  listenedAt: Date;
  artistName: string;
  trackName: string;
  recordingMbid?: string | null;
};

export type CrossSourceCandidate = EchoCandidate & { durationMs?: number | null };

function samePlay(
  incoming: CrossSourceCandidate,
  stored: CrossSourceCandidate,
  incomingStreams: boolean,
): boolean {
  if (!sameTrack(incoming, stored)) return false;
  const delta = incoming.listenedAt.getTime() - stored.listenedAt.getTime();
  const streamedAfter = incomingStreams ? delta : -delta;
  const duration = Math.min(
    incoming.durationMs || stored.durationMs || CROSS_SOURCE_DEFAULT_DURATION_MS,
    CROSS_SOURCE_MAX_DURATION_MS,
  );
  return (
    streamedAfter >= -CROSS_SOURCE_SLACK_MS && streamedAfter <= duration + CROSS_SOURCE_SLACK_MS
  );
}

function sameTrack(a: EchoCandidate, b: EchoCandidate): boolean {
  if (a.recordingMbid && b.recordingMbid) return a.recordingMbid === b.recordingMbid;
  return (
    normalizeName(a.artistName) === normalizeName(b.artistName) &&
    normalizeName(a.trackName) === normalizeName(b.trackName)
  );
}

function epochSecond(date: Date): number {
  return Math.floor(date.getTime() / 1000);
}

function isConnectProvider(provider: string): provider is ScrobblerConnectProvider {
  return CONNECT_PROVIDERS.includes(provider);
}

@Injectable()
export class ScrobblerConnections {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {}

  async listActive(): Promise<SourceConn[]> {
    const cached = await this.cache.getJson<SourceConn[]>(LIST_CACHE_KEY);
    if (cached) return cached.filter((row) => row.lastError !== SCROBBLER_AUTH_FAILED);

    const rows = await this.prisma.sourceConnection.findMany({
      where: { provider: { in: [...MUSIC_SCROBBLER_PROVIDERS] } },
    });
    const mapped = rows.map((row) => this.toConn(row));
    await this.cache.setJson(
      LIST_CACHE_KEY,
      mapped,
      SCROBBLER_CONNECTION_CACHE_TTL_SECONDS,
    );
    return mapped.filter((row) => row.lastError !== SCROBBLER_AUTH_FAILED);
  }

  async get(userId: string, provider: MusicScrobblerProviderId) {
    const row = await this.prisma.sourceConnection.findUnique({
      where: { userId_provider: { userId, provider } },
    });
    return row ? this.toConn(row) : null;
  }

  async hasNative(userId: string): Promise<boolean> {
    const cached = await this.cache.getJson<boolean>(nativeCacheKey(userId));
    if (cached != null) return cached;

    const count = await this.prisma.sourceConnection.count({
      where: {
        userId,
        provider: { in: [...MUSIC_SCROBBLER_PROVIDERS] },
        mode: { in: IMPORT_MODES },
      },
    });
    const active = count > 0;
    await this.cache.setJson(
      nativeCacheKey(userId),
      active,
      SCROBBLER_NATIVE_CACHE_TTL_SECONDS,
    );
    return active;
  }

  async active(userId: string): Promise<SourceConn | null> {
    const row = await this.prisma.sourceConnection.findFirst({
      where: { userId, provider: { in: CONNECT_PROVIDERS } },
    });
    return row ? this.toConn(row) : null;
  }

  async upsert(input: {
    userId: string;
    provider: MusicScrobblerProviderId;
    accessToken: string;
    refreshToken?: string | null;
    expiresAt?: Date | null;
    externalUserId?: string | null;
    syncCursor?: string | null;
    mode?: ScrobblerMode;
    baseUrl?: string | null;
    authUrl?: string | null;
    credentials?: CustomCredentials | SpotifyCredentials | null;
  }): Promise<SourceConn> {
    const accessToken = encryptSecret(input.accessToken);
    const refreshToken =
      input.refreshToken != null && input.refreshToken !== ""
        ? encryptSecret(input.refreshToken)
        : null;
    const credentials = input.credentials
      ? encryptSecret(JSON.stringify(input.credentials))
      : null;
    const fields = {
      accessToken,
      refreshToken,
      expiresAt: input.expiresAt ?? null,
      externalUserId: input.externalUserId ?? null,
      lastError: null,
      forwardError: null,
      baseUrl: input.baseUrl ?? null,
      authUrl: input.authUrl ?? null,
      credentials,
      ...(input.mode ? { mode: input.mode } : {}),
    };
    const row = await this.prisma.$transaction(
      async (tx) => {
        const slot = SLOTS.find((providers) => providers.includes(input.provider));
        if (slot) {
          const other = await tx.sourceConnection.findFirst({
            where: {
              userId: input.userId,
              provider: { in: slot, not: input.provider },
            },
            select: { provider: true },
          });
          if (other) {
            throw new ConflictException(
              `Disconnect ${SLOT_LABELS[other.provider] ?? other.provider} first`,
            );
          }
        }
        const previous = await tx.sourceConnection.findUnique({
          where: {
            userId_provider: { userId: input.userId, provider: input.provider },
          },
          select: { externalUserId: true, baseUrl: true },
        });
        const remoteChanged =
          previous != null &&
          (previous.externalUserId !== fields.externalUserId ||
            (previous.baseUrl ?? null) !== fields.baseUrl);
        const syncCursor =
          input.syncCursor !== undefined
            ? { syncCursor: input.syncCursor }
            : remoteChanged
              ? { syncCursor: null }
              : {};
        return tx.sourceConnection.upsert({
          where: {
            userId_provider: { userId: input.userId, provider: input.provider },
          },
          create: {
            userId: input.userId,
            provider: input.provider,
            syncCursor: input.syncCursor ?? null,
            ...fields,
          },
          update: { ...fields, ...syncCursor },
        });
      },
      { isolationLevel: "Serializable" },
    );
    await this.invalidate(input.userId);
    return this.toConn(row);
  }

  async setMode(userId: string, mode: ScrobblerMode): Promise<SourceConn> {
    const conn = await this.active(userId);
    if (!conn) throw new NotFoundException("Scrobbler not connected");
    const row = await this.prisma.sourceConnection.update({
      where: { id: conn.id },
      data:
        conn.forwardError === SCROBBLER_AUTH_FAILED ? { mode } : { mode, forwardError: null },
    });
    await this.invalidate(userId);
    return this.toConn(row);
  }

  async activeStreaming(userId: string): Promise<SourceConn | null> {
    const row = await this.prisma.sourceConnection.findFirst({
      where: { userId, provider: { in: STREAMING } },
    });
    return row ? this.toConn(row) : null;
  }

  async setStreamingForward(userId: string, forward: boolean): Promise<void> {
    const conn = await this.activeStreaming(userId);
    if (!conn) throw new NotFoundException("Streaming service not connected");
    await this.prisma.sourceConnection.update({
      where: { id: conn.id },
      data: { mode: forward ? "both" : "import" },
    });
    await this.invalidate(userId);
  }

  async streamingStatus(userId: string): Promise<StreamingConnectionStatus | null> {
    const conn = await this.activeStreaming(userId);
    if (!conn) return null;
    return {
      provider: conn.provider as StreamingProvider,
      forward: modeForwards(conn.mode),
      username: decodeSpotifyCredentials(conn.credentials)?.displayName ?? conn.externalUserId,
      lastSyncedAt: conn.lastSyncedAt?.toISOString() ?? null,
      lastError: conn.lastError,
    };
  }

  async updateTokens(
    conn: SourceConn,
    tokens: { accessToken: string; refreshToken: string | null; expiresAt: Date },
  ): Promise<SourceConn> {
    const data = {
      accessToken: encryptSecret(tokens.accessToken),
      refreshToken: tokens.refreshToken ? encryptSecret(tokens.refreshToken) : conn.refreshToken,
      expiresAt: tokens.expiresAt,
    };
    await this.prisma.sourceConnection.updateMany({
      where: { id: conn.id, accessToken: conn.accessToken },
      data,
    });
    await this.cache.del(LIST_CACHE_KEY);
    return { ...conn, ...data };
  }

  async crossSourceDuplicates(
    userId: string,
    provider: string,
    listens: CrossSourceCandidate[],
  ): Promise<Set<number>> {
    const duplicates = new Set<number>();
    const streams = STREAMING.includes(provider);
    const clients = (streams ? CONNECT_PROVIDERS : STREAMING).map(scrobblerSubmissionClient);
    const ordered = listens
      .map((listen, index) => ({ listen, index }))
      .sort((a, b) => a.listen.listenedAt.getTime() - b.listen.listenedAt.getTime());
    const span = CROSS_SOURCE_MAX_DURATION_MS + CROSS_SOURCE_SLACK_MS;
    const claimed = new Set<string>();
    for (let i = 0; i < ordered.length; i += CROSS_SOURCE_QUERY_CHUNK) {
      const chunk = ordered.slice(i, i + CROSS_SOURCE_QUERY_CHUNK);
      const rows = await this.prisma.listen.findMany({
        where: {
          userId,
          submissionClient: { in: clients },
          OR: chunk.map(({ listen }) => ({
            listenedAt: {
              gte: new Date(listen.listenedAt.getTime() - span),
              lte: new Date(listen.listenedAt.getTime() + span),
            },
          })),
        },
        orderBy: { listenedAt: "asc" },
        select: {
          id: true,
          listenedAt: true,
          track: {
            select: {
              title: true,
              recordingMbid: true,
              durationMs: true,
              artist: { select: { name: true } },
            },
          },
        },
      });
      const stored = rows.map((row) => ({
        id: row.id,
        listenedAt: row.listenedAt,
        artistName: row.track.artist.name,
        trackName: row.track.title,
        recordingMbid: row.track.recordingMbid,
        durationMs: row.track.durationMs,
      }));
      for (const { listen, index } of chunk) {
        const match = stored.find((row) => !claimed.has(row.id) && samePlay(listen, row, streams));
        if (!match) continue;
        claimed.add(match.id);
        duplicates.add(index);
      }
    }
    return duplicates;
  }

  async forwardTarget(userId: string): Promise<ForwardTarget | null> {
    const key = forwardTargetCacheKey(userId);
    const cached = await this.cache.getJson<{ target: ForwardTarget | null }>(key);
    if (cached) return cached.target;
    const target = await this.computeForwardTarget(userId);
    await this.cache.setJson(key, { target }, FORWARD_TARGET_CACHE_TTL_SECONDS);
    const current = await this.computeForwardTarget(userId);
    if (JSON.stringify(current) !== JSON.stringify(target)) {
      await this.cache.del(key);
      return current;
    }
    return target;
  }

  private async computeForwardTarget(userId: string): Promise<ForwardTarget | null> {
    const conn = await this.active(userId);
    return conn && isConnectProvider(conn.provider) && modeForwards(conn.mode)
      ? {
          id: conn.id,
          provider: conn.provider,
          authFailed: conn.forwardError === SCROBBLER_AUTH_FAILED,
        }
      : null;
  }

  async forwardedEchoes(
    userId: string,
    provider: string,
    listens: EchoCandidate[],
  ): Promise<Set<number>> {
    if (!listens.length) return new Set();
    const own = scrobblerSubmissionClient(provider);
    const rows = await this.prisma.listen.findMany({
      where: {
        userId,
        AND: [
          {
            OR: [...new Set(listens.map((listen) => epochSecond(listen.listenedAt)))].map(
              (sec) => ({
                listenedAt: { gte: new Date(sec * 1000), lt: new Date((sec + 1) * 1000) },
              }),
            ),
          },
          { OR: [{ submissionClient: null }, { submissionClient: { not: own } }] },
        ],
      },
      select: {
        listenedAt: true,
        track: { select: { title: true, recordingMbid: true, artist: { select: { name: true } } } },
      },
    });
    const byTime = new Map<number, EchoCandidate[]>();
    for (const row of rows) {
      const key = epochSecond(row.listenedAt);
      const list = byTime.get(key) ?? [];
      list.push({
        listenedAt: row.listenedAt,
        artistName: row.track.artist.name,
        trackName: row.track.title,
        recordingMbid: row.track.recordingMbid,
      });
      byTime.set(key, list);
    }
    const echoes = new Set<number>();
    listens.forEach((listen, i) => {
      const local = byTime.get(epochSecond(listen.listenedAt));
      if (local?.some((row) => sameTrack(row, listen))) echoes.add(i);
    });
    return echoes;
  }

  async byId(id: string): Promise<SourceConn | null> {
    const row = await this.prisma.sourceConnection.findUnique({ where: { id } });
    return row ? this.toConn(row) : null;
  }

  async recordForward(
    conn: Pick<SourceConn, "id" | "userId">,
    data: { lastForwardedAt?: Date; forwardError?: string | null },
  ) {
    await this.prisma.sourceConnection.update({ where: { id: conn.id }, data });
    await this.invalidate(conn.userId);
  }

  async connectionStatus(userId: string): Promise<ScrobblerConnectionStatus | null> {
    const conn = await this.active(userId);
    if (!conn || !isConnectProvider(conn.provider)) return null;
    const pendingForwards = await this.prisma.scrobbleOutbox.count({
      where: { connectionId: conn.id },
    });
    return {
      provider: conn.provider,
      mode: (conn.mode as ScrobblerMode | undefined) ?? "import",
      username: conn.externalUserId,
      baseUrl: conn.baseUrl ?? null,
      lastSyncedAt: conn.lastSyncedAt?.toISOString() ?? null,
      lastError: conn.lastError,
      forwardError: conn.forwardError ?? null,
      lastForwardedAt: conn.lastForwardedAt?.toISOString() ?? null,
      pendingForwards,
    };
  }

  async updatePoll(
    id: string,
    data: {
      syncCursor?: string | null;
      lastSyncedAt?: Date | null;
      lastError?: string | null;
    },
    accessToken?: string,
  ): Promise<boolean> {
    const result = await this.prisma.sourceConnection.updateMany({
      where: accessToken === undefined ? { id } : { id, accessToken },
      data,
    });
    await this.cache.del(LIST_CACHE_KEY);
    return result.count > 0;
  }

  async disconnect(userId: string, provider: MusicScrobblerProviderId) {
    const existing = await this.prisma.sourceConnection.findUnique({
      where: { userId_provider: { userId, provider } },
    });
    if (!existing) throw new NotFoundException("Scrobbler not connected");
    await this.prisma.sourceConnection.delete({
      where: { userId_provider: { userId, provider } },
    });
    await this.invalidate(userId);
    return { ok: true as const };
  }

  async lastFmStatus(userId: string) {
    const conn = await this.get(userId, LASTFM_PROVIDER);
    const nativeScrobbling = await this.hasNative(userId);
    return {
      nativeScrobbling,
      lastfm: {
        configured: isLastFmConfigured(),
        connected: Boolean(conn),
        username: conn?.externalUserId ?? null,
        lastSyncedAt: conn?.lastSyncedAt?.toISOString() ?? null,
        lastError: conn?.lastError ?? null,
      },
    };
  }

  sessionKey(conn: SourceConn): string {
    return decryptSecret(conn.accessToken);
  }

  private async invalidate(userId: string) {
    await Promise.all([
      this.cache.del(LIST_CACHE_KEY),
      this.cache.del(nativeCacheKey(userId)),
      this.cache.del(forwardTargetCacheKey(userId)),
    ]);
  }

  private toConn(row: {
    id: string;
    userId: string;
    provider: string;
    externalUserId: string | null;
    accessToken: string;
    refreshToken: string | null;
    expiresAt: Date | null;
    syncCursor: string | null;
    lastSyncedAt: Date | null;
    lastError: string | null;
    mode?: string;
    baseUrl?: string | null;
    authUrl?: string | null;
    credentials?: string | null;
    forwardError?: string | null;
    lastForwardedAt?: Date | null;
  }): SourceConn {
    return {
      id: row.id,
      userId: row.userId,
      provider: row.provider,
      externalUserId: row.externalUserId,
      accessToken: row.accessToken,
      refreshToken: row.refreshToken,
      expiresAt: row.expiresAt,
      syncCursor: row.syncCursor,
      lastSyncedAt: row.lastSyncedAt,
      lastError: row.lastError,
      mode: row.mode ?? "import",
      baseUrl: row.baseUrl ?? null,
      authUrl: row.authUrl ?? null,
      credentials: row.credentials ?? null,
      forwardError: row.forwardError ?? null,
      lastForwardedAt: row.lastForwardedAt ?? null,
    };
  }
}
