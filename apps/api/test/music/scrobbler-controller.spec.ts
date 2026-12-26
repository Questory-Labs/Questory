import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { GUARDS_METADATA } from "@nestjs/common/constants";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SessionUserGuard } from "../../src/music/auth/session-user.guard";
import { ScrobblerController } from "../../src/music/scrobbler/scrobbler.controller";

const WEB = "https://app.example.com";
const USER = { userId: "u1" };

const status = {
  status: vi.fn(),
  assertAvailable: vi.fn(),
  setMode: vi.fn(),
  setStreamingForward: vi.fn(),
  disconnectStreaming: vi.fn(),
  disconnect: vi.fn(),
};
const lastfm = { authorizeUrl: vi.fn() };
const audioscrobbler = { authorizeUrl: vi.fn(), complete: vi.fn() };
const listenbrainz = { connect: vi.fn() };
const spotify = { authorizeUrl: vi.fn(), complete: vi.fn() };

function makeRes() {
  return { redirect: vi.fn().mockReturnValue("redirected") };
}

function location(res: ReturnType<typeof makeRes>) {
  return res.redirect.mock.calls[0][0] as string;
}

describe("ScrobblerController", () => {
  let controller: ScrobblerController;

  beforeEach(() => {
    for (const group of [status, lastfm, audioscrobbler, listenbrainz, spotify]) {
      for (const fn of Object.values(group)) fn.mockReset();
    }
    status.status.mockResolvedValue("status");
    status.assertAvailable.mockResolvedValue(undefined);
    vi.stubEnv("WEB_ORIGIN", `${WEB}/`);
    controller = new ScrobblerController(
      status as never,
      lastfm as never,
      audioscrobbler as never,
      listenbrainz as never,
      spotify as never,
    );
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    "getStatus",
    "setMode",
    "disconnect",
    "authorize",
    "connect",
    "setStreaming",
    "disconnectStreaming",
    "authorizeSpotify",
  ] as const)(
    "%s requires a session",
    (method) => {
      expect(
        Reflect.getMetadata(GUARDS_METADATA, ScrobblerController.prototype[method]),
      ).toContain(SessionUserGuard);
    },
  );

  it("callback is reachable without a session", () => {
    expect(
      Reflect.getMetadata(GUARDS_METADATA, ScrobblerController.prototype.callback),
    ).toBeUndefined();
  });

  it("status delegates to the status service", async () => {
    await expect(controller.getStatus(USER)).resolves.toBe("status");
    expect(status.status).toHaveBeenCalledWith("u1");
  });

  describe("PATCH mode", () => {
    it.each([undefined, {}, { mode: "sync" }])("rejects body %j", async (body) => {
      await expect(controller.setMode(USER, body)).rejects.toBeInstanceOf(BadRequestException);
      expect(status.setMode).not.toHaveBeenCalled();
    });

    it("delegates a valid mode to the status service", async () => {
      status.setMode.mockResolvedValue("status");
      await expect(controller.setMode(USER, { mode: "both" })).resolves.toBe("status");
      expect(status.setMode).toHaveBeenCalledWith("u1", "both");
    });
  });

  describe("DELETE", () => {
    it("delegates to the status service", async () => {
      status.disconnect.mockResolvedValue({ ok: true });
      await expect(controller.disconnect(USER)).resolves.toEqual({ ok: true });
      expect(status.disconnect).toHaveBeenCalledWith("u1");
    });
  });

  describe("POST :provider/authorize", () => {
    it("404s on an unknown provider", async () => {
      await expect(controller.authorize(USER, "spotify", {})).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(status.assertAvailable).not.toHaveBeenCalled();
    });

    it("400s on an invalid body", async () => {
      await expect(
        controller.authorize(USER, "lastfm_custom", { apiUrl: "http://x.example.com" }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("dispatches Last.fm with the parsed mode", async () => {
      lastfm.authorizeUrl.mockResolvedValue("https://last.fm/auth");
      await expect(controller.authorize(USER, "lastfm", {})).resolves.toEqual({
        url: "https://last.fm/auth",
      });
      expect(status.assertAvailable).toHaveBeenCalledWith("u1", "lastfm");
      expect(lastfm.authorizeUrl).toHaveBeenCalledWith("u1", "import");
      expect(audioscrobbler.authorizeUrl).not.toHaveBeenCalled();
    });

    it.each(["librefm", "lastfm_custom"])("dispatches %s to the audioscrobbler auth", async (p) => {
      audioscrobbler.authorizeUrl.mockResolvedValue("https://x/auth");
      const body = { mode: "both", apiUrl: "https://s.example.com/2.0/", apiKey: "k", apiSecret: "s" };
      await expect(controller.authorize(USER, p, body)).resolves.toEqual({ url: "https://x/auth" });
      expect(audioscrobbler.authorizeUrl).toHaveBeenCalledWith("u1", p, body);
      expect(lastfm.authorizeUrl).not.toHaveBeenCalled();
    });

    it.each(["listenbrainz", "listenbrainz_custom"])("400s for token provider %s", async (p) => {
      await expect(controller.authorize(USER, p, {})).rejects.toThrow(
        "Use the connect endpoint for this provider",
      );
      expect(lastfm.authorizeUrl).not.toHaveBeenCalled();
      expect(audioscrobbler.authorizeUrl).not.toHaveBeenCalled();
    });

    it("409s when another provider is active", async () => {
      status.assertAvailable.mockRejectedValue(new ConflictException("Disconnect Libre.fm first"));
      await expect(controller.authorize(USER, "lastfm", {})).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(lastfm.authorizeUrl).not.toHaveBeenCalled();
    });
  });

  describe("streaming", () => {
    const STATE = "a".repeat(32);

    it("validates the Client ID before authorizing", async () => {
      await expect(
        controller.authorizeSpotify(USER, { clientId: "nope" }),
      ).rejects.toBeInstanceOf(BadRequestException);
      spotify.authorizeUrl.mockResolvedValue("https://accounts.spotify.com/authorize");
      const clientId = "0123456789abcdef".repeat(2);
      await expect(controller.authorizeSpotify(USER, { clientId })).resolves.toEqual({
        url: "https://accounts.spotify.com/authorize",
      });
      expect(spotify.authorizeUrl).toHaveBeenCalledWith("u1", clientId);
    });

    it("rejects a non-boolean forward setting", async () => {
      await expect(controller.setStreaming(USER, { forward: "yes" })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      await controller.setStreaming(USER, { forward: true });
      expect(status.setStreamingForward).toHaveBeenCalledWith("u1", true);
    });

    it.each([
      [STATE, undefined, "access_denied", "denied"],
      ["short", "code", undefined, "invalid_state"],
      [STATE, undefined, undefined, "missing_token"],
      [STATE, ["a", "b"], undefined, "missing_token"],
    ])("callback state=%s code=%s error=%s fails with %s", async (state, code, error, reason) => {
      const res = makeRes();
      await controller.spotifyCallback(state, code as never, error, res as never);
      expect(location(res)).toBe(
        `${WEB}/sources?tab=music&scrobbler=error&provider=spotify&reason=${reason}`,
      );
      expect(spotify.complete).not.toHaveBeenCalled();
    });

    it("callback completes the connection and reports failures", async () => {
      const ok = makeRes();
      await controller.spotifyCallback(STATE, "code", undefined, ok as never);
      expect(spotify.complete).toHaveBeenCalledWith(STATE, "code");
      expect(location(ok)).toBe(`${WEB}/sources?tab=music&scrobbler=connected&provider=spotify`);
      spotify.complete.mockRejectedValue(new Error("boom"));
      const failed = makeRes();
      await controller.spotifyCallback(STATE, "code", undefined, failed as never);
      expect(location(failed)).toContain("reason=callback_failed");
    });
  });

  describe("POST :provider/connect", () => {
    it("404s on an unknown provider", async () => {
      await expect(controller.connect(USER, "nope", { token: "t" })).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it.each(["lastfm", "librefm", "lastfm_custom"])("400s for web-auth provider %s", async (p) => {
      await expect(controller.connect(USER, p, { token: "t" })).rejects.toThrow(
        "Use the authorize endpoint for this provider",
      );
      expect(listenbrainz.connect).not.toHaveBeenCalled();
    });

    it.each([undefined, {}, { token: "" }, { token: "t", baseUrl: "http://lb.example.com" }])(
      "400s on body %j",
      async (body) => {
        await expect(controller.connect(USER, "listenbrainz", body)).rejects.toBeInstanceOf(
          BadRequestException,
        );
        expect(status.assertAvailable).not.toHaveBeenCalled();
      },
    );

    it.each(["listenbrainz", "listenbrainz_custom"])("connects %s", async (p) => {
      listenbrainz.connect.mockResolvedValue({ ok: true, username: "rj" });
      const body = { token: " t ", baseUrl: "https://lb.example.com" };
      await expect(controller.connect(USER, p, body)).resolves.toEqual({ ok: true, username: "rj" });
      expect(status.assertAvailable).toHaveBeenCalledWith("u1", p);
      expect(listenbrainz.connect).toHaveBeenCalledWith("u1", p, {
        token: "t",
        mode: "import",
        baseUrl: "https://lb.example.com",
      });
    });

    it("409s before connecting when another provider is active", async () => {
      status.assertAvailable.mockRejectedValue(new ConflictException("x"));
      await expect(
        controller.connect(USER, "listenbrainz", { token: "t" }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(listenbrainz.connect).not.toHaveBeenCalled();
    });
  });

  describe("GET callback/:provider/:state", () => {
    const STATE = "A".repeat(16) + "b_-9".repeat(4);

    it.each(["librefm", "lastfm_custom"])("redirects to connected for %s", async (p) => {
      audioscrobbler.complete.mockResolvedValue({ userId: "u1" });
      const res = makeRes();
      await controller.callback(p, STATE, "tok", res as never);
      expect(audioscrobbler.complete).toHaveBeenCalledWith(p, STATE, "tok");
      expect(location(res)).toBe(`${WEB}/sources?tab=music&scrobbler=connected&provider=${p}`);
    });

    it("redirects with unknown_provider for an unrecognised provider", async () => {
      const res = makeRes();
      await controller.callback("spotify", STATE, "tok", res as never);
      expect(location(res)).toBe(
        `${WEB}/sources?tab=music&scrobbler=error&provider=unknown&reason=unknown_provider`,
      );
      expect(audioscrobbler.complete).not.toHaveBeenCalled();
    });

    it.each(["lastfm", "listenbrainz", "listenbrainz_custom"])(
      "redirects with unknown_provider for non-callback provider %s",
      async (p) => {
        const res = makeRes();
        await controller.callback(p, STATE, "tok", res as never);
        expect(location(res)).toBe(
          `${WEB}/sources?tab=music&scrobbler=error&provider=${p}&reason=unknown_provider`,
        );
      },
    );

    it.each([undefined, ""])("redirects with missing_token for token %j", async (token) => {
      const res = makeRes();
      await controller.callback("librefm", STATE, token, res as never);
      expect(location(res)).toBe(
        `${WEB}/sources?tab=music&scrobbler=error&provider=librefm&reason=missing_token`,
      );
      expect(audioscrobbler.complete).not.toHaveBeenCalled();
    });

    it.each(["short", "x".repeat(33), "a".repeat(31) + "!"])(
      "redirects with invalid_state for malformed state %j",
      async (state) => {
        const res = makeRes();
        await controller.callback("librefm", state, "tok", res as never);
        expect(location(res)).toBe(
          `${WEB}/sources?tab=music&scrobbler=error&provider=librefm&reason=invalid_state`,
        );
        expect(audioscrobbler.complete).not.toHaveBeenCalled();
      },
    );

    it("redirects with missing_token for a repeated token param", async () => {
      const res = makeRes();
      await controller.callback("librefm", STATE, ["a", "b"] as never, res as never);
      expect(location(res)).toBe(
        `${WEB}/sources?tab=music&scrobbler=error&provider=librefm&reason=missing_token`,
      );
      expect(audioscrobbler.complete).not.toHaveBeenCalled();
    });

    it("redirects with callback_failed when completion throws", async () => {
      audioscrobbler.complete.mockRejectedValue(new BadRequestException("invalid_state"));
      const res = makeRes();
      await controller.callback("lastfm_custom", STATE, "tok", res as never);
      expect(location(res)).toBe(
        `${WEB}/sources?tab=music&scrobbler=error&provider=lastfm_custom&reason=callback_failed`,
      );
      expect(res.redirect).toHaveBeenCalledTimes(1);
    });
  });
});
