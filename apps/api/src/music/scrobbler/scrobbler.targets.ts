import { Injectable } from "@nestjs/common";
import { isAudioscrobblerProvider, isListenBrainzProvider } from "@questorylabs/shared";
import { LastFmApiError } from "./audioscrobbler/audioscrobbler.client";
import { ListenBrainzRemoteClient } from "./listenbrainz-remote/listenbrainz-remote.client";
import { ScrobblerConnections } from "./scrobbler.connections";
import {
  AUDIOSCROBBLER_SCROBBLE_BATCH,
  LISTENBRAINZ_SUBMIT_BATCH,
} from "./scrobbler.constants";
import { ScrobblerEndpoints } from "./scrobbler-endpoints";
import {
  ScrobbleForwardError,
  type ForwardListen,
  type SourceConn,
} from "./scrobbler.types";

const MISSING_CREDENTIALS = "missing scrobbler credentials";

@Injectable()
export class ScrobbleTargets {
  constructor(
    private readonly endpoints: ScrobblerEndpoints,
    private readonly listenbrainz: ListenBrainzRemoteClient,
    private readonly connections: ScrobblerConnections,
  ) {}

  batchSize(provider: string): number {
    return isListenBrainzProvider(provider)
      ? LISTENBRAINZ_SUBMIT_BATCH
      : AUDIOSCROBBLER_SCROBBLE_BATCH;
  }

  async submit(conn: SourceConn, listens: ForwardListen[]): Promise<number[]> {
    if (!listens.length) return [];
    if (isListenBrainzProvider(conn.provider)) {
      const endpoint = this.endpoints.listenbrainz(conn);
      if (!endpoint) throw new ScrobbleForwardError(MISSING_CREDENTIALS, true);
      await this.listenbrainz.submit(
        endpoint,
        listens.length === 1 ? "single" : "import",
        listens,
      );
      return [];
    }
    return this.audioscrobbler(conn, (client, sk) => client.scrobble(sk, listens));
  }

  async nowPlaying(conn: SourceConn, listen: ForwardListen): Promise<void> {
    if (isListenBrainzProvider(conn.provider)) {
      const endpoint = this.endpoints.listenbrainz(conn);
      if (!endpoint) throw new ScrobbleForwardError(MISSING_CREDENTIALS, true);
      await this.listenbrainz.submit(endpoint, "playing_now", [listen]);
      return;
    }
    await this.audioscrobbler(conn, (client, sk) => client.updateNowPlaying(sk, listen));
  }

  private async audioscrobbler<T>(
    conn: SourceConn,
    send: (
      client: NonNullable<ReturnType<ScrobblerEndpoints["audioscrobbler"]>>,
      sk: string,
    ) => Promise<T>,
  ): Promise<T> {
    if (!isAudioscrobblerProvider(conn.provider)) {
      throw new ScrobbleForwardError(`unsupported provider ${conn.provider}`);
    }
    const client = this.endpoints.audioscrobbler(conn);
    if (!client) throw new ScrobbleForwardError(MISSING_CREDENTIALS, true);
    try {
      return await send(client, this.connections.sessionKey(conn));
    } catch (err) {
      if (err instanceof LastFmApiError) {
        throw new ScrobbleForwardError(err.message, err.authFailed);
      }
      throw err;
    }
  }
}
