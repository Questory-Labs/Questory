import { Module } from "@nestjs/common";
import { AnilistModule } from "../anilist/anilist.module";
import { BangumiModule } from "../bangumi/bangumi.module";
import { KitsuModule } from "../kitsu/kitsu.module";
import { MalModule } from "../mal/mal.module";
import { ShikimoriModule } from "../shikimori/shikimori.module";
import { TraktModule } from "../trakt/trakt.module";
import { WatchSyncQueue } from "./watch-sync.queue";

@Module({
  imports: [
    TraktModule,
    AnilistModule,
    MalModule,
    KitsuModule,
    BangumiModule,
    ShikimoriModule,
  ],
  providers: [WatchSyncQueue],
  exports: [WatchSyncQueue],
})
export class WatchSyncModule {}
