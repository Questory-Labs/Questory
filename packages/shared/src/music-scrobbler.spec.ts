import { describe, expect, it } from "vitest";
import {
  ListenBrainzConnectSchema,
  MusicScrobblerStatusSchema,
  ScrobblerAuthorizeSchema,
  isAudioscrobblerProvider,
  isListenBrainzProvider,
  modeForwards,
  modeImports,
} from "./music-scrobbler";

const availability = { configured: true, enabled: true };

describe("MusicScrobblerStatusSchema", () => {
  it("accepts a disconnected status", () => {
    const parsed = MusicScrobblerStatusSchema.safeParse({
      nativeScrobbling: false,
      lastfm: {
        configured: true,
        connected: false,
        username: null,
        lastSyncedAt: null,
        lastError: null,
      },
      active: null,
      providers: {
        lastfm: availability,
        librefm: availability,
        lastfm_custom: availability,
        listenbrainz: availability,
        listenbrainz_custom: availability,
      },
      streaming: null,
      streamingProviders: {
        spotify: { ...availability, redirectUri: "https://api.example.com/cb/spotify" },
      },
    });
    expect(parsed.success).toBe(true);
  });

  it("accepts an active forward-only connection", () => {
    const parsed = MusicScrobblerStatusSchema.safeParse({
      nativeScrobbling: false,
      lastfm: {
        configured: false,
        connected: false,
        username: null,
        lastSyncedAt: null,
        lastError: null,
      },
      active: {
        provider: "listenbrainz_custom",
        mode: "forward",
        username: "me",
        baseUrl: "https://lb.example.com/apis/listenbrainz",
        lastSyncedAt: null,
        lastError: null,
        forwardError: null,
        lastForwardedAt: null,
        pendingForwards: 3,
      },
      providers: {
        lastfm: availability,
        librefm: availability,
        lastfm_custom: availability,
        listenbrainz: availability,
        listenbrainz_custom: availability,
      },
      streaming: null,
      streamingProviders: {
        spotify: { ...availability, redirectUri: "https://api.example.com/cb/spotify" },
      },
    });
    expect(parsed.success).toBe(true);
  });
});

describe("connect schemas", () => {
  it("defaults mode to import", () => {
    const parsed = ListenBrainzConnectSchema.parse({ token: "abc" });
    expect(parsed.mode).toBe("import");
  });

  it("rejects non-https instance URLs", () => {
    expect(
      ListenBrainzConnectSchema.safeParse({ token: "abc", baseUrl: "http://lb.local" })
        .success,
    ).toBe(false);
    expect(
      ScrobblerAuthorizeSchema.safeParse({ apiUrl: "ftp://x.example.com" }).success,
    ).toBe(false);
  });

  it("rejects unknown modes", () => {
    expect(ScrobblerAuthorizeSchema.safeParse({ mode: "sync" }).success).toBe(false);
  });
});

describe("provider helpers", () => {
  it("classifies protocol families", () => {
    expect(isAudioscrobblerProvider("librefm")).toBe(true);
    expect(isAudioscrobblerProvider("listenbrainz")).toBe(false);
    expect(isListenBrainzProvider("listenbrainz_custom")).toBe(true);
    expect(isListenBrainzProvider("lastfm")).toBe(false);
  });

  it("derives import and forward from mode", () => {
    expect(modeImports("import")).toBe(true);
    expect(modeImports("both")).toBe(true);
    expect(modeImports("forward")).toBe(false);
    expect(modeImports(null)).toBe(true);
    expect(modeForwards("forward")).toBe(true);
    expect(modeForwards("both")).toBe(true);
    expect(modeForwards("import")).toBe(false);
  });
});
