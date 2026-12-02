import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { CatalogService } from "../catalog/catalog.service";
import { claimTmdbId } from "../catalog/title-merge";
import { TMDB_REQUEST_PACE_MS } from "../tmdb/tmdb.constants";
import { TmdbService } from "../tmdb/tmdb.service";
import { FeatureFlagsService } from "../../features/feature-flags.service";
import { FlagResume } from "../../features/flag-resume";
import { ingestTmdbSeasons, showStatusFields } from "./season-ingest";
import {
  ENRICHMENT_HISTORY_TAKE,
  enrichmentCooldownUntil,
} from "../../lib/enrichment-cooldown";

const FRESH_MS = 7 * 24 * 60 * 60 * 1000;
/** Cap startup backfill so we don't hammer TMDB after a large import. */
const BACKFILL_BATCH = 200;

@Injectable()
export class EnrichmentService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EnrichmentService.name);
  private queue: string[] = [];
  private readonly forceIds = new Set<string>();
  private readonly bypassCooldownIds = new Set<string>();
  private running = false;
  private readonly flagResume: FlagResume;

  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogService,
    private readonly tmdb: TmdbService,
    private readonly flags: FeatureFlagsService,
  ) {
    this.flagResume = new FlagResume(this.flags, () => {
      void this.drain();
    });
  }

  onModuleInit() {
    void this.enqueueMissingRuntimes().finally(() => {
      void this.drain();
    });
  }

  onModuleDestroy() {
    this.flagResume.dispose();
  }

  enqueueTitle(
    titleId: string,
    opts?: { force?: boolean; bypassCooldown?: boolean },
  ) {
    if (opts?.force) this.forceIds.add(titleId);
    if (opts?.bypassCooldown) this.bypassCooldownIds.add(titleId);
    if (!this.queue.includes(titleId)) this.queue.push(titleId);
    void this.drain();
  }

  /** Re-queue titles that still lack runtime (e.g. queue lost on restart). */
  async enqueueMissingRuntimes(limit = BACKFILL_BATCH) {
    if (!this.tmdb.configured()) return 0;
    const titles = await this.prisma.title.findMany({
      where: {
        OR: [{ runtimeMinutes: null }, { runtimeMinutes: { lte: 0 } }],
      },
      orderBy: { updatedAt: "desc" },
      take: limit,
      select: { id: true },
    });
    for (const t of titles) this.enqueueTitle(t.id, { force: true });
    if (titles.length) {
      this.logger.log(`Queued ${titles.length} titles missing runtime`);
    }
    return titles.length;
  }

  private async flagsAllowDrain() {
    return (
      (await this.flags.isDomainEnabled("watch")) &&
      (await this.flags.isSourceEnabled("tmdb"))
    );
  }

  private async drain() {
    if (this.running) return;
    // Claim the lock before the first await. Otherwise every enqueue that
    // lands during flagsAllowDrain starts another drain, and a later shift
    // runs findUnique with an undefined id.
    this.running = true;
    let blocked = false;
    try {
      while (this.queue.length) {
        if (!(await this.flagsAllowDrain())) {
          this.flagResume.schedule();
          blocked = true;
          break;
        }
        const titleId = this.queue.shift();
        if (!titleId) continue;
        try {
          await this.enrichOne(titleId);
        } catch (err) {
          this.logger.warn(
            `Enrich ${titleId}: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
        if (this.queue.length) {
          await new Promise((r) => setTimeout(r, TMDB_REQUEST_PACE_MS));
        }
      }
    } finally {
      this.running = false;
      if (!blocked && this.queue.length) void this.drain();
    }
  }

  private async coolingDown(titleId: string) {
    const history = await this.prisma.titleEnrichmentJob.findMany({
      where: { titleId },
      orderBy: { createdAt: "desc" },
      take: ENRICHMENT_HISTORY_TAKE,
      select: { status: true, completedAt: true, updatedAt: true },
    });
    return enrichmentCooldownUntil(history) !== null;
  }

  private async enrichOne(titleId: string) {
    const title = await this.prisma.title.findUnique({ where: { id: titleId } });
    if (!title) {
      this.forceIds.delete(titleId);
      this.bypassCooldownIds.delete(titleId);
      return;
    }

    const force = this.forceIds.delete(titleId);
    const bypassCooldown = this.bypassCooldownIds.delete(titleId);
    const recentlySynced =
      title.metadataSyncedAt &&
      Date.now() - title.metadataSyncedAt.getTime() < FRESH_MS;
    if (recentlySynced && !force) return;
    if (!bypassCooldown && (await this.coolingDown(titleId))) return;

    const requeued = await this.prisma.titleEnrichmentJob.findFirst({
      where: { titleId, status: "pending" },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });
    const job = requeued
      ? await this.prisma.titleEnrichmentJob.update({
          where: { id: requeued.id },
          data: { status: "running", attempts: { increment: 1 } },
        })
      : await this.prisma.titleEnrichmentJob.create({
          data: { titleId, status: "running" },
        });

    try {
      if (!this.tmdb.configured()) {
        await this.prisma.titleEnrichmentJob.update({
          where: { id: job.id },
          data: {
            status: "failed",
            lastError: "TMDB_API_KEY unset",
            completedAt: new Date(),
          },
        });
        return;
      }

      let detail =
        title.tmdbId != null
          ? title.type === "movie"
            ? await this.tmdb.getMovie(title.tmdbId)
            : await this.tmdb.getTv(title.tmdbId)
          : null;

      if (!detail) {
        const hit =
          title.type === "movie"
            ? await this.tmdb.searchMovie(title.name, title.year)
            : await this.tmdb.searchTv(title.name, title.year);
        // Search payloads omit runtime — always fetch full detail.
        detail =
          title.type === "movie"
            ? await this.tmdb.resolveMovieDetail(hit)
            : await this.tmdb.resolveTvDetail(hit);
      }

      if (!detail) {
        await this.prisma.titleEnrichmentJob.update({
          where: { id: job.id },
          data: {
            status: "failed",
            lastError: "TMDB not found",
            attempts: 1,
            completedAt: new Date(),
          },
        });
        return;
      }

      const canonicalId = await claimTmdbId(
        this.prisma,
        titleId,
        title.type,
        detail.id,
      );
      const canonical =
        canonicalId === titleId
          ? title
          : await this.prisma.title.findUnique({ where: { id: canonicalId } });
      if (!canonical) {
        await this.prisma.titleEnrichmentJob.update({
          where: { id: job.id },
          data: {
            status: "failed",
            lastError: "Canonical title missing",
            attempts: 1,
            completedAt: new Date(),
          },
        });
        return;
      }

      const year =
        this.tmdb.yearFromDate(detail.release_date) ??
        this.tmdb.yearFromDate(detail.first_air_date);
      const runtime =
        this.tmdb.runtimeMinutes(detail) ?? canonical.runtimeMinutes ?? null;
      if (canonical.type === "show" && !detail.seasons) {
        detail = (await this.tmdb.getTv(detail.id)) ?? detail;
      }
      const showFields =
        canonical.type === "show" ? showStatusFields(detail) : null;

      await this.prisma.title.update({
        where: { id: canonicalId },
        data: {
          tmdbId: detail.id,
          overview: detail.overview ?? canonical.overview,
          runtimeMinutes: runtime,
          year: year ?? canonical.year,
          ...(canonical.imageManual
            ? {}
            : {
                posterUrl:
                  this.tmdb.posterUrl(detail.poster_path) ?? canonical.posterUrl,
              }),
          backdropUrl:
            this.tmdb.posterUrl(detail.backdrop_path) ?? canonical.backdropUrl,
          originalLanguage:
            detail.original_language ?? canonical.originalLanguage,
          imdbId: detail.imdb_id ?? canonical.imdbId,
          ...(showFields
            ? {
                status: showFields.status ?? canonical.status,
                lastAirDate: showFields.lastAirDate ?? canonical.lastAirDate,
                totalEpisodes:
                  showFields.totalEpisodes ?? canonical.totalEpisodes,
              }
            : { status: detail.status ?? canonical.status }),
          metadataSyncedAt: new Date(),
        },
      });

      const genres = (detail.genres || []).map((g) => g.name);
      if (genres.length) await this.catalog.linkGenres(canonicalId, genres, "tmdb");

      if (showFields) {
        try {
          await ingestTmdbSeasons(this.prisma, this.tmdb, canonicalId, detail);
        } catch (err) {
          this.logger.warn(
            `Seasons ${canonicalId}: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }

      await this.prisma.titleEnrichmentJob.update({
        where: { id: job.id },
        data: { status: "completed", completedAt: new Date(), attempts: 1 },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Enrich ${titleId}: ${message}`);
      await this.prisma.titleEnrichmentJob.update({
        where: { id: job.id },
        data: {
          status: "failed",
          lastError: message.slice(0, 500),
          attempts: 1,
          completedAt: new Date(),
        },
      });
    }
  }
}
