import { BadRequestException } from "@nestjs/common";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { OutboundTargetError } from "../../src/lib/outbound-url-guard";
import { ListenBrainzRemoteAuth } from "../../src/music/scrobbler/listenbrainz-remote/listenbrainz-remote.auth";
import { ListenBrainzRemoteError } from "../../src/music/scrobbler/listenbrainz-remote/listenbrainz-remote.client";
import { LISTENBRAINZ_DEFAULT_API } from "../../src/music/scrobbler/scrobbler.constants";

describe("ListenBrainzRemoteAuth", () => {
  const validateToken = vi.fn();
  const upsert = vi.fn();
  const pollNow = vi.fn();
  let auth: ListenBrainzRemoteAuth;

  beforeEach(() => {
    validateToken.mockReset();
    upsert.mockReset();
    pollNow.mockReset();
    pollNow.mockResolvedValue(undefined);
    upsert.mockResolvedValue({});
    auth = new ListenBrainzRemoteAuth(
      { validateToken } as never,
      { upsert } as never,
      { pollNow } as never,
    );
  });

  it("requires baseUrl for custom instances", async () => {
    await expect(
      auth.connect("u1", "listenbrainz_custom", { token: "t", mode: "import" }),
    ).rejects.toThrow(new BadRequestException("baseUrl is required"));
    expect(validateToken).not.toHaveBeenCalled();
  });

  it("validates against the default API unguarded and stores no baseUrl", async () => {
    validateToken.mockResolvedValue("rj");
    const result = await auth.connect("u1", "listenbrainz", {
      token: "t",
      mode: "import",
      baseUrl: "https://ignored.example.com",
    });
    expect(result).toEqual({ ok: true, username: "rj" });
    expect(validateToken).toHaveBeenCalledWith({
      baseUrl: LISTENBRAINZ_DEFAULT_API,
      token: "t",
      guarded: false,
    });
    expect(upsert).toHaveBeenCalledWith({
      userId: "u1",
      provider: "listenbrainz",
      accessToken: "t",
      externalUserId: "rj",
      mode: "import",
      baseUrl: null,
    });
    expect(pollNow).toHaveBeenCalledWith("u1", "listenbrainz");
  });

  it("validates custom instances guarded and stores their baseUrl", async () => {
    validateToken.mockResolvedValue("rj");
    await auth.connect("u1", "listenbrainz_custom", {
      token: "t",
      mode: "both",
      baseUrl: "https://lb.example.com",
    });
    expect(validateToken).toHaveBeenCalledWith({
      baseUrl: "https://lb.example.com",
      token: "t",
      guarded: true,
    });
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "listenbrainz_custom",
        mode: "both",
        baseUrl: "https://lb.example.com",
      }),
    );
    expect(pollNow).toHaveBeenCalledWith("u1", "listenbrainz_custom");
  });

  it("does not poll in forward mode", async () => {
    validateToken.mockResolvedValue("rj");
    await auth.connect("u1", "listenbrainz", { token: "t", mode: "forward" });
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ mode: "forward" }));
    expect(pollNow).not.toHaveBeenCalled();
  });

  it("swallows catch-up failures", async () => {
    validateToken.mockResolvedValue("rj");
    pollNow.mockRejectedValue(new Error("later"));
    await expect(
      auth.connect("u1", "listenbrainz", { token: "t", mode: "import" }),
    ).resolves.toEqual({ ok: true, username: "rj" });
  });

  it("rejects a token the server does not recognise", async () => {
    validateToken.mockResolvedValue(null);
    await expect(
      auth.connect("u1", "listenbrainz", { token: "t", mode: "import" }),
    ).rejects.toThrow(new BadRequestException("Invalid ListenBrainz token"));
    expect(upsert).not.toHaveBeenCalled();
  });

  it.each([401, 403])("maps remote %s to an invalid token", async (status) => {
    validateToken.mockRejectedValue(new ListenBrainzRemoteError("no", status));
    await expect(
      auth.connect("u1", "listenbrainz", { token: "t", mode: "import" }),
    ).rejects.toThrow("Invalid ListenBrainz token");
  });

  it("maps outbound guard rejections to a 400", async () => {
    validateToken.mockRejectedValue(new OutboundTargetError("private"));
    const err = await auth
      .connect("u1", "listenbrainz_custom", {
        token: "t",
        mode: "import",
        baseUrl: "https://lb.example.com",
      })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(BadRequestException);
    expect((err as Error).message).toBe("Scrobbler URL is not allowed");
  });

  it.each([new ListenBrainzRemoteError("down", 503), new Error("ECONNRESET"), "weird"])(
    "maps other failures to an unreachable 400 (%s)",
    async (failure) => {
      validateToken.mockRejectedValue(failure);
      const err = await auth
        .connect("u1", "listenbrainz", { token: "t", mode: "import" })
        .catch((e: unknown) => e);
      expect(err).toBeInstanceOf(BadRequestException);
      expect((err as Error).message).toBe("Could not reach the ListenBrainz server");
      expect(upsert).not.toHaveBeenCalled();
    },
  );
});
