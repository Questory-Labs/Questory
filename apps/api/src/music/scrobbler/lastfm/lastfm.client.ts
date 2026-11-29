import { Injectable } from "@nestjs/common";
import {
  resolveLastFmApiKey,
  resolveLastFmApiSecret,
} from "../../lib/runtime-config";
import { AudioscrobblerClient } from "../audioscrobbler/audioscrobbler.client";

export {
  LastFmApiError,
  signLastFmParams,
  type LastFmError,
} from "../audioscrobbler/audioscrobbler.client";

const LASTFM_API = "https://ws.audioscrobbler.com/2.0/";

@Injectable()
export class LastFmClient extends AudioscrobblerClient {
  constructor() {
    super(() => ({
      apiUrl: LASTFM_API,
      apiKey: resolveLastFmApiKey(),
      apiSecret: resolveLastFmApiSecret(),
      guarded: false,
      label: "Last.fm",
    }));
  }
}
