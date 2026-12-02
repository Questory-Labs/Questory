import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ForbiddenException, Logger } from "@nestjs/common";
import { FeatureFlagsService } from "../../src/features/feature-flags.service";
import { FEATURE_FLAGS_TTL_MS } from "../../src/features/features.constants";
import type { PrismaService } from "../../src/prisma/prisma.service";

const ENV_KEYS = [
  "FEATURE_MUSIC",
  "FEATURE_WATCH",
  "FEATURE_READ",
  "NEXT_PUBLIC_ENABLE_MUSIC",
  "NEXT_PUBLIC_ENABLE_WATCH",
  "NEXT_PUBLIC_ENABLE_READ",
] as const;

describe("FeatureFlagsService", () => {
  const findMany = vi.fn();
  const upsert = vi.fn();
  let service: FeatureFlagsService;
  const savedEnv: Record<string, string | undefined> = {};

  beforeEach(() => {
    findMany.mockReset().mockResolvedValue([]);
    upsert.mockReset().mockResolvedValue({});
    for (const key of ENV_KEYS) {
      savedEnv[key] = process.env[key];
      delete process.env[key];
    }
    service = new FeatureFlagsService({
      appConfig: { findMany, upsert },
    } as unknown as PrismaService);
  });

  afterEach(() => {
    for (const key of ENV_KEYS) {
      if (savedEnv[key] === undefined) delete process.env[key];
      else process.env[key] = savedEnv[key];
    }
  });

  it("defaults domains off and sources on", async () => {
    const status = await service.getPublicStatus();
    expect(status.music.enabled).toBe(false);
    expect(status.watch.enabled).toBe(false);
    expect(status.read.enabled).toBe(false);
    expect(status.sources.kitsu).toBe(true);
    expect(status.sources.listenbrainzScrobbler).toBe(true);
  });

  describe("required env", () => {
    afterEach(() => vi.unstubAllEnvs());

    it("disables an integration whose env is missing, even when AppConfig enables it", async () => {
      vi.stubEnv("ANILIST_CLIENT_ID", "id");
      vi.stubEnv("ANILIST_CLIENT_SECRET", " ");
      findMany.mockResolvedValue([{ key: "source.anilist", value: "true" }]);
      const admin = await service.getAdminFlags();
      expect(admin.sources.anilist).toEqual({ enabled: false, origin: "env" });
      await expect(service.assertSourceEnabled("anilist")).rejects.toBeInstanceOf(ForbiddenException);
      expect((await service.getPublicStatus()).sources.anilist).toBe(false);
    });

    it("enables an integration once its env is present", async () => {
      vi.stubEnv("ANILIST_CLIENT_ID", "id");
      vi.stubEnv("ANILIST_CLIENT_SECRET", "secret");
      expect(await service.getAdminFlags()).toMatchObject({
        sources: { anilist: { enabled: true, origin: "default" } },
      });
    });

    it("keeps an admin toggle-on ineffective while env is missing", async () => {
      vi.stubEnv("TRAKT_CLIENT_ID", "");
      vi.stubEnv("TRAKT_CLIENT_SECRET", "");
      await service.setSource("trakt", true);
      expect(await service.isSourceEnabled("trakt")).toBe(false);
    });

    it("logs missing env names at startup without values", () => {
      vi.stubEnv("TMDB_API_KEY", "");
      vi.stubEnv("LASTFM_API_KEY", "super-secret-value");
      vi.stubEnv("LASTFM_API_SECRET", "");
      vi.stubEnv("LASTFM_REDIRECT_URI", "");
      const warn = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
      service.onModuleInit();
      const lines = warn.mock.calls.map((c) => String(c[0]));
      expect(lines).toContain('Integration "tmdb" disabled: missing env TMDB_API_KEY');
      expect(lines).toContain(
        'Integration "lastfm" disabled: missing env LASTFM_API_SECRET, LASTFM_REDIRECT_URI',
      );
      expect(lines.join("\n")).not.toContain("super-secret-value");
      expect(lines.some((l) => l.includes('"kitsu"'))).toBe(false);
      warn.mockRestore();
    });
  });

  it("keeps demo off unless AppConfig enables it", async () => {
    expect(await service.isDemoEnabled()).toBe(false);
    expect((await service.getPublicStatus()).demo.enabled).toBe(false);
    service.invalidate();
    findMany.mockResolvedValue([{ key: "demo.enabled", value: "true" }]);
    expect(await service.isDemoEnabled()).toBe(true);
    expect((await service.getPublicStatus()).demo.enabled).toBe(true);
  });

  it("prefers AppConfig over env", async () => {
    process.env.FEATURE_MUSIC = "true";
    findMany.mockResolvedValue([
      { key: "feature.music", value: "false" },
    ]);
    expect(await service.isDomainEnabled("music")).toBe(false);
    const admin = await service.getAdminFlags();
    expect(admin.domains.music).toEqual({ enabled: false, origin: "db" });
  });

  it("prefers FEATURE_* over NEXT_PUBLIC_ENABLE_*", async () => {
    process.env.FEATURE_MUSIC = "false";
    process.env.NEXT_PUBLIC_ENABLE_MUSIC = "true";
    expect(await service.isDomainEnabled("music")).toBe(false);
    const admin = await service.getAdminFlags();
    expect(admin.domains.music.origin).toBe("env");
  });

  it("falls back to NEXT_PUBLIC_ENABLE_* when FEATURE_* is unset", async () => {
    process.env.NEXT_PUBLIC_ENABLE_WATCH = "true";
    expect(await service.isDomainEnabled("watch")).toBe(true);
  });

  it("uses last-known values when a later DB read fails", async () => {
    findMany.mockResolvedValueOnce([
      { key: "feature.read", value: "true" },
    ]);
    expect(await service.isDomainEnabled("read")).toBe(true);
    findMany.mockRejectedValue(new Error("db down"));
    vi.useFakeTimers();
    vi.advanceTimersByTime(FEATURE_FLAGS_TTL_MS + 1);
    expect(await service.isDomainEnabled("read")).toBe(true);
    vi.useRealTimers();
  });

  it("patches L1 immediately on setDomain", async () => {
    await service.setDomain("music", true);
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { key: "feature.music" },
        create: { key: "feature.music", value: "true" },
      }),
    );
    expect(await service.isDomainEnabled("music")).toBe(true);
  });

  it("throws 403 when a domain is disabled", async () => {
    await expect(service.assertDomainEnabled("music")).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it("notifies listeners on setDomain and unsubscribes", async () => {
    const fn = vi.fn();
    const stop = service.onChange(fn);
    await service.setDomain("music", true);
    expect(fn).toHaveBeenCalledTimes(1);
    stop();
    await service.setDomain("music", false);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("allows a shared route when any listed domain is on", async () => {
    await service.setDomain("read", true);
    await expect(
      service.assertAnyDomainEnabled(["watch", "read"]),
    ).resolves.toBeUndefined();
  });

  it("throws when none of the listed domains are on", async () => {
    await expect(
      service.assertAnyDomainEnabled(["watch", "read"]),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
