import { Module } from "@nestjs/common";
import { AnalyticsModule } from "./analytics/analytics.module";
import { AnilistModule } from "./anilist/anilist.module";
import { BangumiModule } from "./bangumi/bangumi.module";
import { CatalogModule } from "./catalog/catalog.module";
import { EnrichmentModule } from "./enrichment/enrichment.module";
import { ImportsModule } from "./imports/imports.module";
import { InternalModule } from "./internal/internal.module";
import { LetterboxdModule } from "./letterboxd/letterboxd.module";
import { LetterboxdScrapeSyncService } from "./letterboxd/letterboxd-scrape-sync.service";
import { KitsuModule } from "./kitsu/kitsu.module";
import { MalModule } from "./mal/mal.module";
import { ShikimoriModule } from "./shikimori/shikimori.module";
import { TmdbModule } from "./tmdb/tmdb.module";
import { TraktModule } from "./trakt/trakt.module";
import { UsersModule } from "./users/users.module";
import { WebhooksModule } from "./webhooks/webhooks.module";
import { ManualModule } from "./manual/manual.module";
import { WatchTrendingModule } from "./trending/trending.module";
import { WATCH_CRON_SYNC, type WatchCronSync } from "../cron/watch-cron.token";
import { WatchSyncModule } from "./sync/watch-sync.module";
import { WatchSyncQueue } from "./sync/watch-sync.queue";

@Module({
  imports: [
    UsersModule,
    CatalogModule,
    TmdbModule,
    EnrichmentModule,
    TraktModule,
    AnilistModule,
    MalModule,
    KitsuModule,
    BangumiModule,
    ShikimoriModule,
    LetterboxdModule,
    ImportsModule,
    WebhooksModule,
    AnalyticsModule,
    InternalModule,
    ManualModule,
    WatchTrendingModule,
    WatchSyncModule,
  ],
  providers: [
    {
      provide: WATCH_CRON_SYNC,
      useFactory: (
        queue: WatchSyncQueue,
        letterboxd: LetterboxdScrapeSyncService,
      ): WatchCronSync => ({
        runTraktSync: () => queue.enqueueConnected("trakt"),
        runAnilistSync: () => queue.enqueueConnected("anilist"),
        runMalSync: () => queue.enqueueConnected("mal"),
        runKitsuSync: () => queue.enqueueConnected("kitsu"),
        runBangumiSync: () => queue.enqueueConnected("bangumi"),
        runShikimoriSync: () => queue.enqueueConnected("shikimori"),
        runLetterboxdScrape: () => letterboxd.syncAll(),
        startUserSync: (userId) => queue.enqueueUser(userId),
      }),
      inject: [WatchSyncQueue, LetterboxdScrapeSyncService],
    },
  ],
  exports: [WATCH_CRON_SYNC],
})
export class WatchModule {}
