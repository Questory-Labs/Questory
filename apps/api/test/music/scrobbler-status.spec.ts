import { ConflictException, NotFoundException } from "@nestjs/common";
import { SCROBBLER_CONNECT_PROVIDERS } from "@questorylabs/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ScrobblerStatusService } from "../../src/music/scrobbler/scrobbler.status";

describe("ScrobblerStatusService", () => {
  const lastFmStatus = vi.fn();
  const connectionStatus = vi.fn();
  const streamingStatus = vi.fn();
  const setStreamingForward = vi.fn();
  const activeStreaming = vi.fn();
  const active = vi.fn();
  const lastfmFinish = vi.fn();
  const isSourceEnabled = vi.fn();
  const setMode = vi.fn();
  const disconnect = vi.fn();
  const pollNow = vi.fn();
  let service: ScrobblerStatusService;

  beforeEach(() => {
    for (const fn of [
      lastFmStatus,
      connectionStatus,
      streamingStatus,
      setStreamingForward,
      activeStreaming,
      active,
      lastfmFinish,
      isSourceEnabled,
      setMode,
      disconnect,
      pollNow,
    ]) {
      fn.mockReset();
    }
    lastfmFinish.mockResolvedValue(undefined);
    lastFmStatus.mockResolvedValue({
      nativeScrobbling: false,
      lastfm: { configured: true, connected: false },
    });
    connectionStatus.mockResolvedValue(null);
    streamingStatus.mockResolvedValue(null);
    isSourceEnabled.mockResolvedValue(true);
    vi.stubEnv("LASTFM_API_KEY", "");
    vi.stubEnv("LIBREFM_API_KEY", "");
    vi.stubEnv("SCROBBLER_CALLBACK_BASE_URL", "");
    service = new ScrobblerStatusService(
      {
        lastFmStatus,
        connectionStatus,
        streamingStatus,
        setStreamingForward,
        activeStreaming,
        active,
        setMode,
        disconnect,
      } as never,
      { finishPending: lastfmFinish } as never,
      { isSourceEnabled } as never,
      { pollNow } as never,
    );
    pollNow.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("finishes a pending Last.fm session before reading status", async () => {
    const order: string[] = [];
    lastfmFinish.mockImplementation(async () => {
      order.push("lastfm");
    });
    connectionStatus.mockImplementation(async () => {
      order.push("read");
      return null;
    });
    await service.status("u1");
    expect(lastfmFinish).toHaveBeenCalledWith("u1");
    expect(order.indexOf("read")).toBeGreaterThan(order.indexOf("lastfm"));
  });

  it("merges legacy status, the active connection, and provider availability", async () => {
    const activeStatus = { provider: "listenbrainz", mode: "both" };
    connectionStatus.mockResolvedValue(activeStatus);
    const result = await service.status("u1");
    expect(result.nativeScrobbling).toBe(false);
    expect(result.lastfm).toEqual({ configured: true, connected: false });
    expect(result.active).toBe(activeStatus);
    expect(Object.keys(result.providers).sort()).toEqual([...SCROBBLER_CONNECT_PROVIDERS].sort());
  });

  it("reports configured from env per provider", async () => {
    let result = await service.status("u1");
    expect(result.providers.lastfm.configured).toBe(false);
    expect(result.providers.librefm.configured).toBe(false);
    expect(result.providers.lastfm_custom.configured).toBe(false);
    expect(result.providers.listenbrainz.configured).toBe(true);
    expect(result.providers.listenbrainz_custom.configured).toBe(true);

    vi.stubEnv("LASTFM_API_KEY", "k");
    vi.stubEnv("LASTFM_API_SECRET", "s");
    vi.stubEnv("LASTFM_REDIRECT_URI", "http://x/cb");
    vi.stubEnv("LIBREFM_API_KEY", "k");
    vi.stubEnv("LIBREFM_API_SECRET", "s");
    vi.stubEnv("SCROBBLER_CALLBACK_BASE_URL", "https://api.example.com/cb");
    result = await service.status("u1");
    expect(result.providers.lastfm.configured).toBe(true);
    expect(result.providers.librefm.configured).toBe(true);
    expect(result.providers.lastfm_custom.configured).toBe(true);
  });

  it("reports enabled from the provider feature flags", async () => {
    isSourceEnabled.mockImplementation(
      async (flag: string) => flag !== "customScrobblers" && flag !== "librefm",
    );
    const result = await service.status("u1");
    expect(result.providers.lastfm.enabled).toBe(true);
    expect(result.providers.listenbrainz.enabled).toBe(true);
    expect(result.providers.librefm.enabled).toBe(false);
    expect(result.providers.lastfm_custom.enabled).toBe(false);
    expect(result.providers.listenbrainz_custom.enabled).toBe(false);
    expect(isSourceEnabled).toHaveBeenCalledWith("listenbrainzScrobbler");
  });

  describe("streaming", () => {
    it("reports the connection beside the scrobbler with a loopback redirect", async () => {
      const streaming = { provider: "spotify", forward: false };
      const active = { provider: "lastfm", mode: "import" };
      streamingStatus.mockResolvedValue(streaming);
      connectionStatus.mockResolvedValue(active);
      vi.stubEnv("SCROBBLER_CALLBACK_BASE_URL", "http://localhost:4000/cb");
      const result = await service.status("u1");
      expect(result.active).toBe(active);
      expect(result.streaming).toBe(streaming);
      expect(result.streamingProviders.spotify).toEqual({
        configured: true,
        enabled: true,
        redirectUri: "http://127.0.0.1:4000/cb/spotify",
      });
    });

    it("sets forwarding and disconnects only the streaming service", async () => {
      await service.setStreamingForward("u1", true);
      expect(setStreamingForward).toHaveBeenCalledWith("u1", true);
      activeStreaming.mockResolvedValue({ provider: "spotify" });
      disconnect.mockResolvedValue({ ok: true });
      await service.disconnectStreaming("u1");
      expect(disconnect).toHaveBeenCalledWith("u1", "spotify");
      activeStreaming.mockResolvedValue(null);
      await expect(service.disconnectStreaming("u1")).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe("assertAvailable", () => {
    it("passes when nothing is connected", async () => {
      active.mockResolvedValue(null);
      await expect(service.assertAvailable("u1", "librefm")).resolves.toBeUndefined();
      expect(active).toHaveBeenCalledWith("u1");
    });

    it("passes when the same provider is active", async () => {
      active.mockResolvedValue({ provider: "librefm" });
      await expect(service.assertAvailable("u1", "librefm")).resolves.toBeUndefined();
    });

    it("throws 409 naming the other active provider", async () => {
      active.mockResolvedValue({ provider: "listenbrainz" });
      const err = await service.assertAvailable("u1", "lastfm").catch((e: unknown) => e);
      expect(err).toBeInstanceOf(ConflictException);
      expect((err as ConflictException).getStatus()).toBe(409);
      expect((err as Error).message).toBe("Disconnect ListenBrainz first");
    });

    it("falls back to the raw provider id for unknown labels", async () => {
      active.mockResolvedValue({ provider: "mystery" });
      await expect(service.assertAvailable("u1", "lastfm")).rejects.toThrow(
        "Disconnect mystery first",
      );
    });
  });

  describe("setMode", () => {
    it.each(["import", "both"] as const)("polls after switching to %s", async (mode) => {
      setMode.mockResolvedValue({ provider: "librefm" });
      const result = await service.setMode("u1", mode);
      expect(setMode).toHaveBeenCalledWith("u1", mode);
      expect(pollNow).toHaveBeenCalledWith("u1", "librefm");
      expect(result).toMatchObject({ nativeScrobbling: false, active: null });
    });

    it("does not poll for forward", async () => {
      setMode.mockResolvedValue({ provider: "librefm" });
      await service.setMode("u1", "forward");
      expect(pollNow).not.toHaveBeenCalled();
    });

    it("swallows catch-up failures", async () => {
      setMode.mockResolvedValue({ provider: "lastfm" });
      pollNow.mockRejectedValue(new Error("later"));
      await expect(service.setMode("u1", "import")).resolves.toBeDefined();
    });

    it("propagates not-connected errors", async () => {
      setMode.mockRejectedValue(new NotFoundException("Scrobbler not connected"));
      await expect(service.setMode("u1", "import")).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe("disconnect", () => {
    it("404s when nothing is connected", async () => {
      active.mockResolvedValue(null);
      await expect(service.disconnect("u1")).rejects.toBeInstanceOf(NotFoundException);
      expect(disconnect).not.toHaveBeenCalled();
    });

    it("disconnects the active provider", async () => {
      active.mockResolvedValue({ provider: "listenbrainz_custom" });
      disconnect.mockResolvedValue({ ok: true });
      await expect(service.disconnect("u1")).resolves.toEqual({ ok: true });
      expect(disconnect).toHaveBeenCalledWith("u1", "listenbrainz_custom");
    });
  });
});
