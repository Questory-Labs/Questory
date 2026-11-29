import { Injectable } from "@nestjs/common";
import { AudioscrobblerSource } from "../audioscrobbler/audioscrobbler.source";
import { LASTFM_PROVIDER } from "../scrobbler.constants";
import { ScrobblerConnections } from "../scrobbler.connections";
import { isLastFmConfigured } from "../../lib/runtime-config";
import { LastFmClient } from "./lastfm.client";

@Injectable()
export class LastFmSource extends AudioscrobblerSource {
  readonly id = LASTFM_PROVIDER;

  constructor(
    private readonly client: LastFmClient,
    connections: ScrobblerConnections,
  ) {
    super(connections);
  }

  isConfigured() {
    return isLastFmConfigured();
  }

  protected clientFor() {
    return this.client;
  }
}
