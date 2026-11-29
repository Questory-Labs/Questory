import { Injectable } from "@nestjs/common";
import {
  isCustomLastFmConfigured,
  isLibreFmConfigured,
} from "../../lib/runtime-config";
import { ScrobblerConnections } from "../scrobbler.connections";
import { ScrobblerEndpoints } from "../scrobbler-endpoints";
import type { SourceConn } from "../scrobbler.types";
import { AudioscrobblerSource } from "./audioscrobbler.source";

@Injectable()
export class LibreFmSource extends AudioscrobblerSource {
  readonly id = "librefm" as const;

  constructor(
    private readonly endpoints: ScrobblerEndpoints,
    connections: ScrobblerConnections,
  ) {
    super(connections);
  }

  isConfigured() {
    return isLibreFmConfigured();
  }

  protected clientFor(conn: SourceConn) {
    return this.endpoints.audioscrobbler(conn);
  }
}

@Injectable()
export class CustomLastFmSource extends AudioscrobblerSource {
  readonly id = "lastfm_custom" as const;

  constructor(
    private readonly endpoints: ScrobblerEndpoints,
    connections: ScrobblerConnections,
  ) {
    super(connections);
  }

  isConfigured() {
    return isCustomLastFmConfigured();
  }

  protected clientFor(conn: SourceConn) {
    return this.endpoints.audioscrobbler(conn);
  }
}
