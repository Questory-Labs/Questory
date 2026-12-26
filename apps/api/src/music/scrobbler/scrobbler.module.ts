import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { CatalogModule } from "../catalog/catalog.module";
import { EnrichmentModule } from "../enrichment/enrichment.module";
import { PlayingNowModule } from "../playing-now/playing-now.module";
import { UsersModule } from "../users/users.module";
import { AudioscrobblerAuth } from "./audioscrobbler/audioscrobbler.auth";
import {
  CustomLastFmSource,
  LibreFmSource,
} from "./audioscrobbler/audioscrobbler.sources";
import { LastFmAuth } from "./lastfm/lastfm.auth";
import { LastFmClient } from "./lastfm/lastfm.client";
import { LastFmController } from "./lastfm/lastfm.controller";
import { LastFmSource } from "./lastfm/lastfm.source";
import { ListenBrainzNativeMutexGuard } from "./listenbrainz-native-mutex.guard";
import { ListenBrainzRemoteAuth } from "./listenbrainz-remote/listenbrainz-remote.auth";
import { ListenBrainzRemoteClient } from "./listenbrainz-remote/listenbrainz-remote.client";
import {
  CustomListenBrainzSource,
  ListenBrainzRemoteSource,
} from "./listenbrainz-remote/listenbrainz-remote.source";
import { LibreFmClient, ScrobblerEndpoints } from "./scrobbler-endpoints";
import { ScrobblerConnections } from "./scrobbler.connections";
import { ScrobblerController } from "./scrobbler.controller";
import { ScrobbleForwarder } from "./scrobbler.forwarder";
import { ScrobblerLoop } from "./scrobbler.loop";
import { ScrobbleOutboxDrain } from "./scrobbler.outbox";
import { ScrobblerStatusService } from "./scrobbler.status";
import { ScrobbleTargets } from "./scrobbler.targets";
import { SpotifyAuth } from "./spotify/spotify.auth";
import { SpotifyClient } from "./spotify/spotify.client";
import { SpotifySource } from "./spotify/spotify.source";
import { SCROBBLE_SOURCES } from "./scrobbler.tokens";
import type { ScrobbleSource } from "./scrobbler.types";

const SOURCE_CLASSES = [
  LastFmSource,
  LibreFmSource,
  CustomLastFmSource,
  ListenBrainzRemoteSource,
  CustomListenBrainzSource,
  SpotifySource,
];

@Module({
  imports: [
    AuthModule,
    UsersModule,
    CatalogModule,
    PlayingNowModule,
    EnrichmentModule,
  ],
  controllers: [LastFmController, ScrobblerController],
  providers: [
    ScrobblerConnections,
    LastFmClient,
    LibreFmClient,
    ListenBrainzRemoteClient,
    ScrobblerEndpoints,
    SpotifyClient,
    ...SOURCE_CLASSES,
    LastFmAuth,
    AudioscrobblerAuth,
    ListenBrainzRemoteAuth,
    SpotifyAuth,
    ScrobblerStatusService,
    ScrobbleTargets,
    ScrobbleForwarder,
    ScrobbleOutboxDrain,
    ScrobblerLoop,
    ListenBrainzNativeMutexGuard,
    {
      provide: SCROBBLE_SOURCES,
      useFactory: (...sources: ScrobbleSource[]): ScrobbleSource[] => sources,
      inject: SOURCE_CLASSES,
    },
  ],
  exports: [
    ScrobblerConnections,
    ScrobbleForwarder,
    ListenBrainzNativeMutexGuard,
    SCROBBLE_SOURCES,
  ],
})
export class ScrobblerModule {}
