import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { CatalogService } from "../catalog/catalog.service";
import { EnrichmentService } from "../enrichment/enrichment.service";
import { UsersService } from "../users/users.service";
import { ReadCatalogService } from "../../read/catalog/catalog.service";
import {
  mapAniListListStatus,
  mapAniListMangaFormat,
  mangaProgressPercent,
} from "../../read/anilist/manga-map";
import {
  resolveAniListClientId,
  resolveAniListClientSecret,
  resolveAniListRedirectUri,
} from "../lib/runtime-config";
import { providerFetch } from "../../lib/qhttp-outbound";
import { FeatureFlagsService } from "../../features/feature-flags.service";
import { resolveListSyncHalves } from "../../features/list-sync-scope";
import type { ListSyncScope } from "@questorylabs/shared";
import { isDroppedListStatus } from "../catalog/list-status";
import { disconnectSourceConnection } from "../lib/disconnect";
import { throwIfRateLimited } from "../../lib/provider-rate-limit";

const SYNC_ERROR_MAX = 300;

@Injectable()
export class AnilistService {
  private readonly logger = new Logger(AnilistService.name);
  private readonly gql = "https://graphql.anilist.co";
  /** In-flight syncList user ids (process-local; for UI status). */
  private readonly syncingUsers = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogService,
    private readonly enrichment: EnrichmentService,
    private readonly users: UsersService,
    private readonly readCatalog: ReadCatalogService,
    private readonly flags: FeatureFlagsService,
  ) {}

  configured() {
    return Boolean(resolveAniListClientId() && resolveAniListClientSecret());
  }

  authUrl(state?: string) {
    if (!this.configured()) {
      throw new BadRequestException("ANILIST_CLIENT_ID/SECRET not configured");
    }
    const params = new URLSearchParams({
      client_id: resolveAniListClientId(),
      redirect_uri: resolveAniListRedirectUri(),
      response_type: "code",
      ...(state ? { state } : {}),
    });
    return `https://anilist.co/api/v2/oauth/authorize?${params}`;
  }

  async exchangeCode(code: string, userId?: string) {
    if (!this.configured()) {
      throw new BadRequestException("ANILIST_CLIENT_ID/SECRET not configured");
    }
    const user = await this.users.resolveUser(userId);
    if (!user) throw new NotFoundException("No user");

    const res = await providerFetch("https://anilist.co/api/v2/oauth/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        grant_type: "authorization_code",
        client_id: resolveAniListClientId(),
        client_secret: resolveAniListClientSecret(),
        redirect_uri: resolveAniListRedirectUri(),
        code,
      }),
    });
    if (!res.ok) {
      this.logger.warn(
        `AniList token exchange failed (${res.status}): ${(await res.text()).slice(0, 200)}`,
      );
      throw new BadRequestException(
        `AniList token exchange failed (${res.status})`,
      );
    }
    const data = (await res.json().catch(() => null)) as {
      access_token?: string;
    } | null;
    const accessToken = data?.access_token;
    if (!accessToken) {
      throw new BadRequestException(
        "AniList token response missing access_token",
      );
    }

    const existing = await this.prisma.sourceConnection.findUnique({
      where: {
        userId_provider: { userId: user.id, provider: "anilist" },
      },
    });

    await this.prisma.sourceConnection.upsert({
      where: {
        userId_provider: { userId: user.id, provider: "anilist" },
      },
      create: {
        userId: user.id,
        provider: "anilist",
        accessToken,
      },
      update: { accessToken, lastError: null },
    });

    if (!existing) {
      void this.syncList(user.id).catch((e) =>
        this.logger.error(
          `AniList sync failed: ${e instanceof Error ? e.message : e}`,
        ),
      );
    }

    return { ok: true, userId: user.id };
  }

  disconnect(userId: string) {
    return disconnectSourceConnection(this.prisma, this.users, userId, "anilist");
  }

  async getConnection(userId?: string) {
    const user = await this.users.resolveUser(userId);
    if (!user) return null;
    const conn = await this.prisma.sourceConnection.findUnique({
      where: { userId_provider: { userId: user.id, provider: "anilist" } },
    });
    return {
      connected: Boolean(conn),
      userId: user.id,
      syncing: Boolean(conn && this.syncingUsers.has(user.id)),
      lastSyncedAt: conn?.lastSyncedAt?.toISOString() ?? null,
    };
  }

  isSyncing(userId: string) {
    return this.syncingUsers.has(userId);
  }

  async syncList(userId?: string, scope: ListSyncScope = "both") {
    const halves = await resolveListSyncHalves(this.flags, "anilist", scope);
    if (halves.skip) {
      this.logger.debug("AniList sync skipped (feature flags)");
      return { ok: true, skipped: true, accepted: 0, mangaAccepted: 0 };
    }
    const user = await this.users.resolveUser(userId);
    if (!user) throw new NotFoundException("No user");
    const conn = await this.prisma.sourceConnection.findUnique({
      where: { userId_provider: { userId: user.id, provider: "anilist" } },
    });
    if (!conn) throw new BadRequestException("AniList not connected");

    this.syncingUsers.add(user.id);
    try {
      return await this.runSyncList(user.id, conn, halves);
    } catch (err) {
      await this.recordSyncFailure(conn.id, err);
      throw err;
    } finally {
      this.syncingUsers.delete(user.id);
    }
  }

  private async recordSyncFailure(connectionId: string, err: unknown) {
    const message =
      err instanceof Error && !err.name.startsWith("PrismaClient")
        ? err.message
        : "Sync failed";
    await this.prisma.sourceConnection
      .update({
        where: { id: connectionId },
        data: { lastError: message.slice(0, SYNC_ERROR_MAX) },
      })
      .catch((e) =>
        this.logger.warn(
          `AniList lastError write failed: ${e instanceof Error ? e.message : e}`,
        ),
      );
  }

  private async readGql<T>(res: Response, label: string): Promise<T> {
    if (!res.ok) {
      throwIfRateLimited(res, "AniList");
      throw new BadRequestException(
        `AniList ${label} request failed (${res.status}): ${(await res.text()).slice(0, 200)}`,
      );
    }
    return (await res.json()) as T;
  }

  private async runSyncList(
    userId: string,
    conn: { id: string; accessToken: string },
    halves: { watch: boolean; read: boolean },
  ) {
    const query = `
      query {
        Viewer { id name }
        MediaListCollection(type: ANIME, userId: 0, status_not: PLANNING) {
          lists {
            entries {
              id status score(format: POINT_10_DECIMAL) progress
              updatedAt
              completedAt { year month day }
              startedAt { year month day }
              media {
                id idMal
                title { romaji english native }
                seasonYear episodes duration
                genres
                type format
              }
            }
          }
        }
      }
    `;

    // First get Viewer id
    const viewerRes = await providerFetch(this.gql, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${conn.accessToken}`,
        Accept: "application/json",
      },
      body: JSON.stringify({
        query: `{ Viewer { id name } }`,
      }),
    });
    const viewerJson = await this.readGql<{
      data?: { Viewer?: { id: number; name: string } };
    }>(viewerRes, "viewer");
    const viewerId = viewerJson.data?.Viewer?.id;
    if (!viewerId) throw new BadRequestException("AniList Viewer missing");

    let accepted = 0;
    if (halves.watch) {
    const listRes = await providerFetch(this.gql, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${conn.accessToken}`,
        Accept: "application/json",
      },
      body: JSON.stringify({
        query: query.replace("userId: 0", `userId: ${viewerId}`),
      }),
    });
    const listJson = await this.readGql<{
      data?: {
        MediaListCollection?: {
          lists: {
            entries: {
              id: number;
              status: string;
              score: number;
              progress: number;
              updatedAt?: number;
              completedAt?: { year?: number; month?: number; day?: number };
              media: {
                id: number;
                idMal?: number;
                title: { romaji?: string; english?: string; native?: string };
                seasonYear?: number;
                episodes?: number;
                duration?: number;
                genres?: string[];
                format?: string;
              };
            }[];
          }[];
        };
      };
      errors?: unknown;
    }>(listRes, "anime list");

    if (listJson.errors) {
      throw new BadRequestException(
        `AniList GraphQL error: ${JSON.stringify(listJson.errors).slice(0, 300)}`,
      );
    }
    if (!listJson.data) {
      throw new BadRequestException("AniList anime list response missing data");
    }

    const lists = listJson.data.MediaListCollection?.lists || [];
    const seen = new Set<number>();
    for (const list of lists) {
      for (const entry of list.entries) {
        if (seen.has(entry.id)) continue;
        seen.add(entry.id);
        const media = entry.media;
        const name =
          media.title.english ||
          media.title.romaji ||
          media.title.native ||
          `AniList ${media.id}`;
        const isMovie = media.format === "MOVIE";
        const title = await this.catalog.upsertTitle({
          type: isMovie ? "movie" : "show",
          name,
          year: media.seasonYear ?? null,
          anilistId: media.id,
          malId: media.idMal ?? null,
          runtimeMinutes: media.duration ?? null,
        });
        if (media.genres?.length) {
          await this.catalog.linkGenres(title.id, media.genres, "anilist");
        }

        const watchedAt = this.resolveDate(entry);
        const precision = entry.completedAt?.year ? "day" : "unknown";
        const dedupeKey = `anilist:list:${entry.id}:${entry.status}:${entry.progress}`;

        if (
          entry.status === "COMPLETED" ||
          entry.status === "CURRENT" ||
          entry.status === "REPEATING" ||
          entry.progress > 0
        ) {
          await this.catalog.recordWatch({
            userId,
            titleId: title.id,
            watchedAt,
            source: "anilist",
            dedupeKey,
            action: "import",
            progress:
              entry.status === "COMPLETED"
                ? 100
                : media.episodes && media.episodes > 0
                  ? Math.min(
                      100,
                      Math.round((entry.progress / media.episodes) * 100),
                    )
                  : 50,
            rating: entry.score || null,
            precision,
            runtimeMinutes: media.duration ?? null,
          });
          accepted += 1;
        }

        if (entry.score) {
          await this.catalog.upsertListState({
            userId,
            titleId: title.id,
            listType: "rating",
            source: "anilist",
            rating: entry.score,
            listedAt: watchedAt,
          });
        }

        await this.catalog.syncDroppedListState({
          userId,
          titleId: title.id,
          source: "anilist",
          dropped: isDroppedListStatus(entry.status),
          listedAt: watchedAt,
        });

        this.enrichment.enqueueTitle(title.id);
      }
    }
    }

    const mangaAccepted = halves.read
      ? await this.syncMangaList(userId, conn.accessToken, viewerId)
      : 0;

    await this.prisma.sourceConnection.update({
      where: { id: conn.id },
      data: {
        lastSyncedAt: new Date(),
        lastError: null,
        externalUserId: String(viewerId),
      },
    });

    return { ok: true, accepted, mangaAccepted, userId };
  }

  private async syncMangaList(
    userId: string,
    accessToken: string,
    viewerId: number,
  ) {
    const query = `
      query {
        MediaListCollection(type: MANGA, userId: ${viewerId}) {
          lists {
            entries {
              id status score(format: POINT_10_DECIMAL) progress progressVolumes
              updatedAt
              completedAt { year month day }
              startedAt { year month day }
              media {
                id idMal
                title { romaji english native }
                chapters volumes
                genres
                format
                status
                countryOfOrigin
                startDate { year }
                coverImage { large medium }
              }
            }
          }
        }
      }
    `;

    const listRes = await providerFetch(this.gql, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
      body: JSON.stringify({ query }),
    });
    const listJson = await this.readGql<{
      data?: {
        MediaListCollection?: {
          lists: {
            entries: {
              id: number;
              status: string;
              score: number;
              progress: number;
              progressVolumes?: number;
              updatedAt?: number;
              completedAt?: { year?: number; month?: number; day?: number };
              media: {
                id: number;
                idMal?: number;
                title: { romaji?: string; english?: string; native?: string };
                chapters?: number;
                volumes?: number;
                genres?: string[];
                format?: string;
                status?: string;
                countryOfOrigin?: string;
                startDate?: { year?: number };
                coverImage?: { large?: string; medium?: string };
              };
            }[];
          }[];
        };
      };
      errors?: unknown;
    }>(listRes, "manga list");

    if (listJson.errors) {
      throw new BadRequestException(
        `AniList manga GraphQL error: ${JSON.stringify(listJson.errors).slice(0, 300)}`,
      );
    }
    if (!listJson.data) {
      throw new BadRequestException("AniList manga list response missing data");
    }

    let accepted = 0;
    const lists = listJson.data.MediaListCollection?.lists || [];
    const seen = new Set<number>();
    for (const list of lists) {
      for (const entry of list.entries) {
        if (seen.has(entry.id)) continue;
        seen.add(entry.id);
        const media = entry.media;
        const name =
          media.title.english ||
          media.title.romaji ||
          media.title.native ||
          `AniList ${media.id}`;
        const format = mapAniListMangaFormat(media.format);
        const listStatus = mapAniListListStatus(entry.status);
        const readAt = this.resolveDate(entry);
        const precision = entry.completedAt?.year ? "day" : "unknown";
        const progressVolumes = entry.progressVolumes ?? 0;

        const title = await this.readCatalog.upsertTitle({
          format,
          name,
          year: media.startDate?.year ?? null,
          chapters: media.chapters ?? null,
          volumes: media.volumes ?? null,
          coverUrl: media.coverImage?.large || media.coverImage?.medium || null,
          anilistId: media.id,
          malId: media.idMal ?? null,
          countryOfOrigin: media.countryOfOrigin ?? null,
          publishingStatus: media.status ?? null,
        });

        if (media.genres?.length) {
          await this.readCatalog.linkGenres(title.id, media.genres, "anilist");
        }

        await this.readCatalog.upsertListState({
          userId,
          readTitleId: title.id,
          listStatus,
          source: "anilist",
          score: entry.score || null,
          progressChapters: entry.progress ?? 0,
          progressVolumes,
          listedAt: readAt,
        });

        // PLANNING → list state only (no synthetic ReadEvent).
        if (entry.status === "PLANNING") {
          accepted += 1;
          continue;
        }

        if (
          entry.status === "COMPLETED" ||
          entry.status === "CURRENT" ||
          entry.status === "REPEATING" ||
          entry.progress > 0 ||
          progressVolumes > 0
        ) {
          const dedupeKey = `anilist:manga:${entry.id}:${entry.status}:${entry.progress}:${progressVolumes}`;
          await this.readCatalog.recordProgress({
            userId,
            readTitleId: title.id,
            readAt,
            source: "anilist",
            dedupeKey,
            action: "import",
            status: entry.status,
            chaptersRead: entry.progress ?? null,
            volumesRead: progressVolumes || null,
            progress: mangaProgressPercent(
              entry.progress,
              media.chapters,
              entry.status,
            ),
            rating: entry.score || null,
            precision,
            chaptersTotal: entry.progress ?? 0,
          });
          accepted += 1;
        }
      }
    }

    return accepted;
  }

  private resolveDate(entry: {
    updatedAt?: number;
    completedAt?: { year?: number; month?: number; day?: number };
  }) {
    const c = entry.completedAt;
    if (c?.year) {
      const m = c.month ?? 1;
      const d = c.day ?? 1;
      return new Date(Date.UTC(c.year, m - 1, d, 12, 0, 0));
    }
    if (entry.updatedAt) return new Date(entry.updatedAt * 1000);
    return new Date();
  }
}
