import { describe, expect, it } from "vitest";
import { scrobblerConnectBody } from "./ScrobblerConnectForm";

const fields = {
  apiUrl: " https://s.example/2.0/ ",
  authUrl: "",
  apiKey: "k",
  apiSecret: "s",
  token: " t ",
  baseUrl: "https://lb.example",
};

describe("scrobblerConnectBody", () => {
  it("sends only the mode for env-configured web-auth providers", () => {
    expect(scrobblerConnectBody("lastfm", "both", fields)).toEqual({ mode: "both" });
    expect(scrobblerConnectBody("librefm", "import", fields)).toEqual({ mode: "import" });
  });

  it("trims custom Last.fm-compatible fields and drops blanks", () => {
    expect(scrobblerConnectBody("lastfm_custom", "forward", fields)).toEqual({
      mode: "forward",
      apiUrl: "https://s.example/2.0/",
      authUrl: undefined,
      apiKey: "k",
      apiSecret: "s",
    });
  });

  it("sends the token, and the base URL only for custom ListenBrainz", () => {
    expect(scrobblerConnectBody("listenbrainz", "import", fields)).toEqual({
      mode: "import",
      token: "t",
    });
    expect(scrobblerConnectBody("listenbrainz_custom", "import", fields)).toEqual({
      mode: "import",
      token: "t",
      baseUrl: "https://lb.example",
    });
  });
});
